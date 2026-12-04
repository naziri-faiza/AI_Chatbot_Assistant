const jwt = require("jsonwebtoken");
const pool = require("../db");

/**
 * Verifies a Bearer JWT from the Authorization header, loads the current user
 * role and active status from PostgreSQL, and attaches `req.user`.
 */
async function authenticateToken(req, res, next) {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({
            success: false,
            message: "Authentication token is required.",
        });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
        return res.status(401).json({
            success: false,
            message: "Authentication token is required.",
        });
    }

    if (!process.env.JWT_SECRET) {
        console.error("JWT_SECRET environment variable is not configured.");
        return res.status(500).json({
            success: false,
            message: "Server authentication configuration error.",
        });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        if (!decoded || !decoded.userId) {
            return res.status(401).json({
                success: false,
                message: "Invalid authentication token.",
            });
        }

        const userResult = await pool.query(
            `SELECT id, role, is_active
             FROM users
             WHERE id = $1
             LIMIT 1`,
            [decoded.userId]
        );

        const user = userResult.rows[0];
        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Authentication account no longer exists.",
            });
        }

        if (!user.is_active) {
            return res.status(403).json({
                success: false,
                message: "Account is disabled. Contact an administrator.",
            });
        }

        req.user = { userId: user.id, role: user.role || "user" };
        return next();
    } catch (error) {
        if (error.name === "TokenExpiredError") {
            return res.status(401).json({
                success: false,
                message: "Authentication token has expired.",
            });
        }

        if (error.name === "JsonWebTokenError") {
            return res.status(401).json({
                success: false,
                message: "Invalid authentication token.",
            });
        }

        console.error("Auth middleware error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to verify authentication right now.",
        });
    }
}

/**
 * Enforces administrator role on protected admin routes.
 */
function requireAdmin(req, res, next) {
    if (!req.user || req.user.role !== "admin") {
        return res.status(403).json({
            success: false,
            message: "Administrator access required.",
        });
    }
    return next();
}

authenticateToken.requireAdmin = requireAdmin;
module.exports = authenticateToken;
