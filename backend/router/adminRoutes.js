const express = require("express");
const pool = require("../db");
const authenticateToken = require("../middleware/authMiddleware");
const { CATEGORIES, isValidCategory } = require("../config/categories");

const router = express.Router();

// Enforce authentication and admin role on every admin endpoint
router.use(authenticateToken, authenticateToken.requireAdmin);

/**
 * GET /api/admin/overview
 * Real PostgreSQL metrics for users, conversations, messages, feedback, and AI logs.
 */
router.get("/overview", async (req, res) => {
    try {
        const [
            usersStats,
            convStats,
            msgStats,
            aiStats,
            categoryBreakdown,
            feedbackStats,
        ] = await Promise.all([
            pool.query(`
                SELECT
                    COUNT(*)::int AS total_users,
                    COUNT(*) FILTER (WHERE is_active = true)::int AS active_users,
                    COUNT(*) FILTER (WHERE role = 'admin')::int AS admin_users
                FROM users
            `),
            pool.query(`SELECT COUNT(*)::int AS total_conversations FROM conversations`),
            pool.query(`SELECT COUNT(*)::int AS total_messages FROM messages`),
            pool.query(`
                SELECT
                    COUNT(*)::int AS total_requests,
                    COUNT(*) FILTER (WHERE success = true)::int AS successful_requests,
                    COUNT(*) FILTER (WHERE success = false)::int AS failed_requests,
                    COALESCE(ROUND(AVG(latency_ms))::int, 0) AS avg_latency_ms,
                    COALESCE(SUM(total_tokens), 0)::int AS total_tokens
                FROM ai_request_logs
            `),
            pool.query(`
                SELECT
                    c.id AS category,
                    c.name,
                    c.is_enabled,
                    COUNT(DISTINCT conv.id)::int AS conversations,
                    COUNT(m.id)::int AS messages,
                    COALESCE((
                        SELECT COUNT(*)::int
                        FROM ai_request_logs l
                        WHERE l.category = c.id
                    ), 0) AS ai_requests
                FROM bot_categories c
                LEFT JOIN conversations conv ON conv.category = c.id
                LEFT JOIN messages m ON m.conversation_id = conv.id
                GROUP BY c.id, c.name, c.is_enabled
                ORDER BY conversations DESC, c.id ASC
            `),
            pool.query(`
                SELECT
                    COUNT(*) FILTER (WHERE feedback = 1)::int AS helpful,
                    COUNT(*) FILTER (WHERE feedback = -1)::int AS not_helpful
                FROM messages
                WHERE role = 'assistant'
            `),
        ]);

        return res.status(200).json({
            success: true,
            overview: {
                users: usersStats.rows[0],
                conversations: convStats.rows[0].total_conversations,
                messages: msgStats.rows[0].total_messages,
                ai: aiStats.rows[0],
                feedback: feedbackStats.rows[0],
                categories: categoryBreakdown.rows,
            },
        });
    } catch (error) {
        console.error("Admin overview error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to load admin overview metrics.",
        });
    }
});

/**
 * GET /api/admin/users?page=1&limit=10&search=
 * Paginated, searchable user list exposing only safe fields.
 */
router.get("/users", async (req, res) => {
    try {
        const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
        const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 10));
        const offset = (page - 1) * limit;
        const search = typeof req.query.search === "string" ? req.query.search.trim() : "";

        const whereClause = search ? `WHERE u.name ILIKE $1 OR u.email ILIKE $1` : "";
        const countParams = search ? [`%${search}%`] : [];
        const listParams = search ? [`%${search}%`, limit, offset] : [limit, offset];
        const limitIdx = search ? "$2" : "$1";
        const offsetIdx = search ? "$3" : "$2";

        const [countResult, usersResult] = await Promise.all([
            pool.query(
                `SELECT COUNT(*)::int AS total FROM users u ${whereClause}`,
                countParams
            ),
            pool.query(
                `SELECT
                    u.id,
                    u.name,
                    u.email,
                    u.role,
                    u.is_active,
                    u.created_at,
                    COUNT(c.id)::int AS conversation_count
                 FROM users u
                 LEFT JOIN conversations c ON c.user_id = u.id
                 ${whereClause}
                 GROUP BY u.id
                 ORDER BY u.created_at DESC, u.id DESC
                 LIMIT ${limitIdx} OFFSET ${offsetIdx}`,
                listParams
            ),
        ]);

        const total = countResult.rows[0].total;
        return res.status(200).json({
            success: true,
            users: usersResult.rows,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.max(1, Math.ceil(total / limit)),
            },
        });
    } catch (error) {
        console.error("Admin list users error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to fetch users.",
        });
    }
});

/**
 * PATCH /api/admin/users/:id/status
 * Enable or disable a user account safely (prevents self-deactivation).
 */
router.patch("/users/:id/status", async (req, res) => {
    try {
        const { id } = req.params;
        const { is_active } = req.body || {};

        if (!/^\d+$/.test(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID.",
            });
        }

        if (typeof is_active !== "boolean") {
            return res.status(400).json({
                success: false,
                message: "is_active must be a boolean.",
            });
        }

        if (String(id) === String(req.user.userId) && is_active === false) {
            return res.status(400).json({
                success: false,
                message: "You cannot disable your own administrator account.",
            });
        }

        const updated = await pool.query(
            `UPDATE users
             SET is_active = $1, updated_at = NOW()
             WHERE id = $2
             RETURNING id, name, email, role, is_active, created_at`,
            [is_active, id]
        );

        if (updated.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "User not found.",
            });
        }

        return res.status(200).json({
            success: true,
            user: updated.rows[0],
        });
    } catch (error) {
        console.error("Admin update user status error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to update user status.",
        });
    }
});

/**
 * GET /api/admin/ai-logs?page=1&limit=20&category=&status=
 * Paginated privacy-safe AI monitoring logs.
 */
router.get("/ai-logs", async (req, res) => {
    try {
        const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
        const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
        const offset = (page - 1) * limit;
        const category = typeof req.query.category === "string" ? req.query.category.trim() : "";
        const status = typeof req.query.status === "string" ? req.query.status.trim() : "";

        const conditions = [];
        const params = [];

        if (category) {
            if (!isValidCategory(category)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid category filter.",
                });
            }
            params.push(category);
            conditions.push(`category = $${params.length}`);
        }

        if (status === "success" || status === "failed") {
            params.push(status === "success");
            conditions.push(`success = $${params.length}`);
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

        const countResult = await pool.query(
            `SELECT COUNT(*)::int AS total FROM ai_request_logs ${whereClause}`,
            params
        );

        const listParams = [...params, limit, offset];
        const logsResult = await pool.query(
            `SELECT id, category, success, latency_ms, error_code, prompt_tokens, completion_tokens, total_tokens, created_at
             FROM ai_request_logs
             ${whereClause}
             ORDER BY created_at DESC, id DESC
             LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
            listParams
        );

        const total = countResult.rows[0].total;
        return res.status(200).json({
            success: true,
            logs: logsResult.rows,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.max(1, Math.ceil(total / limit)),
            },
        });
    } catch (error) {
        console.error("Admin AI logs error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to fetch AI request logs.",
        });
    }
});

/**
 * GET /api/admin/categories
 * List all 5 categories with enabled status, usage counts, and feedback stats.
 */
router.get("/categories", async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT
                c.id,
                c.name,
                c.is_enabled,
                c.updated_at,
                COUNT(DISTINCT conv.id)::int AS conversations,
                COUNT(m.id)::int AS messages,
                COUNT(m.id) FILTER (WHERE m.role = 'assistant' AND m.feedback = 1)::int AS helpful_count,
                COUNT(m.id) FILTER (WHERE m.role = 'assistant' AND m.feedback = -1)::int AS not_helpful_count
            FROM bot_categories c
            LEFT JOIN conversations conv ON conv.category = c.id
            LEFT JOIN messages m ON m.conversation_id = conv.id
            GROUP BY c.id, c.name, c.is_enabled, c.updated_at
            ORDER BY c.id ASC
        `);

        const enriched = result.rows.map((row) => ({
            ...row,
            description: CATEGORIES[row.id]?.shortDescription || "",
        }));

        return res.status(200).json({
            success: true,
            categories: enriched,
        });
    } catch (error) {
        console.error("Admin categories error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to fetch category statistics.",
        });
    }
});

/**
 * PATCH /api/admin/categories/:id
 * Enable or disable a bot category.
 */
router.patch("/categories/:id", async (req, res) => {
    try {
        const { id } = req.params;
        const { is_enabled } = req.body || {};

        if (!isValidCategory(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid category ID.",
            });
        }

        if (typeof is_enabled !== "boolean") {
            return res.status(400).json({
                success: false,
                message: "is_enabled must be a boolean.",
            });
        }

        const updated = await pool.query(
            `UPDATE bot_categories
             SET is_enabled = $1, updated_at = NOW()
             WHERE id = $2
             RETURNING id, name, is_enabled, updated_at`,
            [is_enabled, id]
        );

        return res.status(200).json({
            success: true,
            category: updated.rows[0],
        });
    } catch (error) {
        console.error("Admin toggle category error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to update category status.",
        });
    }
});

module.exports = router;
