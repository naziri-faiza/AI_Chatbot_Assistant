const express = require("express");
const pool = require("../db");
const authenticateToken = require("../middleware/authMiddleware");
const { isValidCategory } = require("../config/categories");
const { evaluateCategoryScope } = require("../services/categoryGuard");
const {
    isCategoryEnabled,
    classifyErrorCode,
    logAIRequest,
} = require("../services/telemetryService");
const {
    generateAIResponse,
    streamAIResponse,
    AIServiceError,
} = require("../services/aiService");

const router = express.Router();

// All conversation routes require a valid JWT
router.use(authenticateToken);

/**
 * POST /api/conversations
 * Create a new conversation locked to a validated category.
 */
router.post("/", async (req, res) => {
    try {
        const { title, category } = req.body || {};
        let cleanTitle = "New Chat";
        let cleanCategory = "general";

        if (title !== undefined) {
            if (typeof title !== "string") {
                return res.status(400).json({
                    success: false,
                    message: "Title must be a string.",
                });
            }

            const trimmed = title.trim();
            if (trimmed.length > 150) {
                return res.status(400).json({
                    success: false,
                    message: "Title must be 150 characters or fewer.",
                });
            }

            if (trimmed.length > 0) {
                cleanTitle = trimmed;
            }
        }

        if (category !== undefined) {
            if (!isValidCategory(category)) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Invalid category. Allowed values: healthcare, finance, education, technology, general.",
                });
            }
            cleanCategory = category;
        }

        if (!(await isCategoryEnabled(cleanCategory))) {
            return res.status(403).json({
                success: false,
                message: "This bot category is currently disabled by an administrator.",
            });
        }

        const result = await pool.query(
            `INSERT INTO conversations (user_id, title, category)
             VALUES ($1, $2, $3)
             RETURNING id, user_id, title, category, created_at, updated_at`,
            [req.user.userId, cleanTitle, cleanCategory]
        );

        return res.status(201).json({
            success: true,
            conversation: result.rows[0],
        });
    } catch (error) {
        console.error("Create conversation error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to create conversation right now.",
        });
    }
});

/**
 * GET /api/conversations
 * Retrieve conversations belonging to the authenticated user (optionally filtered by category).
 */
router.get("/", async (req, res) => {
    try {
        const { category } = req.query;

        if (category !== undefined) {
            if (!isValidCategory(category)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid category filter.",
                });
            }

            const filtered = await pool.query(
                `SELECT id, user_id, title, category, created_at, updated_at
                 FROM conversations
                 WHERE user_id = $1 AND category = $2
                 ORDER BY updated_at DESC, created_at DESC`,
                [req.user.userId, category]
            );

            return res.status(200).json({
                success: true,
                conversations: filtered.rows,
            });
        }

        const result = await pool.query(
            `SELECT id, user_id, title, category, created_at, updated_at
             FROM conversations
             WHERE user_id = $1
             ORDER BY updated_at DESC, created_at DESC`,
            [req.user.userId]
        );

        return res.status(200).json({
            success: true,
            conversations: result.rows,
        });
    } catch (error) {
        console.error("Get conversations error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to fetch conversations right now.",
        });
    }
});

/**
 * PATCH /api/conversations/:id
 * Category switching on an existing conversation is disallowed to enforce category isolation.
 */
router.patch("/:id", async (req, res) => {
    const { id } = req.params;
    if (!/^\d+$/.test(id)) {
        return res.status(400).json({
            success: false,
            message: "Invalid conversation ID.",
        });
    }

    return res.status(400).json({
        success: false,
        message:
            "Conversation category is locked after creation. Please start a new chat in the desired category.",
    });
});

/**
 * GET /api/conversations/:id/messages
 * Retrieve messages for a conversation if it belongs to the authenticated user.
 */
router.get("/:id/messages", async (req, res) => {
    try {
        const { id } = req.params;

        if (!/^\d+$/.test(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid conversation ID.",
            });
        }

        const convResult = await pool.query(
            `SELECT id, user_id, title, category, created_at, updated_at
             FROM conversations
             WHERE id = $1`,
            [id]
        );

        if (convResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Conversation not found.",
            });
        }

        const conversation = convResult.rows[0];
        if (String(conversation.user_id) !== String(req.user.userId)) {
            return res.status(403).json({
                success: false,
                message: "You do not have permission to access this conversation.",
            });
        }

        const messagesResult = await pool.query(
            `SELECT id, conversation_id, role, content, feedback, created_at
             FROM messages
             WHERE conversation_id = $1
             ORDER BY created_at ASC, id ASC`,
            [id]
        );

        return res.status(200).json({
            success: true,
            conversation,
            messages: messagesResult.rows,
        });
    } catch (error) {
        console.error("Get conversation messages error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to fetch messages right now.",
        });
    }
});

async function validateMessageRequest(req, res) {
    const { id } = req.params;
    const { content, category: expectedCategory } = req.body || {};

    if (!/^\d+$/.test(id)) {
        res.status(400).json({
            success: false,
            message: "Invalid conversation ID.",
        });
        return null;
    }

    if (typeof content !== "string" || !content.trim()) {
        res.status(400).json({
            success: false,
            message: "Message content is required.",
        });
        return null;
    }

    const cleanContent = content.trim();
    if (cleanContent.length > 4000) {
        res.status(400).json({
            success: false,
            message: "Message content must be 4000 characters or fewer.",
        });
        return null;
    }

    if (!process.env.GEMINI_API_KEY?.trim()) {
        res.status(503).json({
            success: false,
            message: "AI service is not configured on the server.",
        });
        return null;
    }

    const convResult = await pool.query(
        `SELECT id, user_id, title, category
         FROM conversations
         WHERE id = $1`,
        [id]
    );

    if (convResult.rows.length === 0) {
        res.status(404).json({
            success: false,
            message: "Conversation not found.",
        });
        return null;
    }

    const conversation = convResult.rows[0];
    if (String(conversation.user_id) !== String(req.user.userId)) {
        res.status(403).json({
            success: false,
            message: "You do not have permission to access this conversation.",
        });
        return null;
    }

    if (!isValidCategory(conversation.category)) {
        res.status(400).json({
            success: false,
            message: "Conversation has an unsupported category.",
        });
        return null;
    }

    if (!(await isCategoryEnabled(conversation.category))) {
        res.status(403).json({
            success: false,
            message: "This bot category is currently disabled by an administrator.",
        });
        return null;
    }

    if (
        expectedCategory !== undefined &&
        expectedCategory !== conversation.category
    ) {
        res.status(400).json({
            success: false,
            message:
                "Conversation category mismatch. Please stay in the conversation's assigned category.",
        });
        return null;
    }

    return { id, cleanContent, conversation };
}

async function fetchRecentHistory(conversationId) {
    const historyResult = await pool.query(
        `SELECT role, content
         FROM (
             SELECT id, role, content, created_at
             FROM messages
             WHERE conversation_id = $1
             ORDER BY created_at DESC, id DESC
             LIMIT 20
         ) recent
         ORDER BY created_at ASC, id ASC`,
        [conversationId]
    );
    return historyResult.rows;
}

/**
 * POST /api/conversations/:id/messages
 * Save user message, enforce category scope, generate AI reply, save & return.
 */
router.post("/:id/messages", async (req, res) => {
    try {
        const validated = await validateMessageRequest(req, res);
        if (!validated) return;

        const { id, cleanContent, conversation } = validated;

        const priorHistory = await fetchRecentHistory(id);
        const scope = await evaluateCategoryScope(
            cleanContent,
            conversation.category,
            priorHistory
        );

        const userMsgResult = await pool.query(
            `INSERT INTO messages (conversation_id, role, content)
             VALUES ($1, $2, $3)
             RETURNING id, conversation_id, role, content, feedback, created_at`,
            [id, "user", cleanContent]
        );
        const userMessage = userMsgResult.rows[0];

        let aiReply;
        if (scope.decision === "reject" || scope.decision === "clarify") {
            aiReply = scope.replyText;
        } else {
            const fullHistory = [
                ...priorHistory,
                { role: "user", content: cleanContent },
            ];
            const aiStart = Date.now();
            try {
                aiReply = await generateAIResponse(
                    fullHistory,
                    conversation.category
                );
                logAIRequest({
                    userId: req.user.userId,
                    category: conversation.category,
                    success: true,
                    latencyMs: Date.now() - aiStart,
                });
            } catch (aiErr) {
                logAIRequest({
                    userId: req.user.userId,
                    category: conversation.category,
                    success: false,
                    latencyMs: Date.now() - aiStart,
                    errorCode: classifyErrorCode(aiErr),
                });
                throw aiErr;
            }
        }

        const assistantMsgResult = await pool.query(
            `INSERT INTO messages (conversation_id, role, content)
             VALUES ($1, $2, $3)
             RETURNING id, conversation_id, role, content, feedback, created_at`,
            [id, "assistant", aiReply]
        );
        const assistantMessage = assistantMsgResult.rows[0];

        const nextTitle =
            conversation.title === "New Chat"
                ? cleanContent.slice(0, 60) + (cleanContent.length > 60 ? "..." : "")
                : conversation.title;

        await pool.query(
            `UPDATE conversations
             SET title = $1, updated_at = NOW()
             WHERE id = $2`,
            [nextTitle, id]
        );

        return res.status(201).json({
            success: true,
            userMessage,
            assistantMessage,
            conversationTitle: nextTitle,
            outOfScope: scope.decision === "reject",
            suggestedCategory: scope.suggestedCategory,
        });
    } catch (error) {
        if (error instanceof AIServiceError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
        }

        console.error("Send message error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to process message right now.",
        });
    }
});

/**
 * POST /api/conversations/:id/messages/stream
 * Stream an AI reply via Server-Sent Events (SSE) with category scope enforcement.
 */
router.post("/:id/messages/stream", async (req, res) => {
    try {
        const validated = await validateMessageRequest(req, res);
        if (!validated) return;

        const { id, cleanContent, conversation } = validated;

        const priorHistory = await fetchRecentHistory(id);
        const scope = await evaluateCategoryScope(
            cleanContent,
            conversation.category,
            priorHistory
        );

        const userMsgResult = await pool.query(
            `INSERT INTO messages (conversation_id, role, content)
             VALUES ($1, $2, $3)
             RETURNING id, conversation_id, role, content, feedback, created_at`,
            [id, "user", cleanContent]
        );
        const userMessage = userMsgResult.rows[0];

        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Connection", "keep-alive");
        res.flushHeaders?.();

        const sendEvent = (event, data) => {
            res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
        };

        sendEvent("userMessage", { userMessage });

        try {
            let fullReply;
            if (scope.decision === "reject" || scope.decision === "clarify") {
                fullReply = scope.replyText;
                sendEvent("chunk", { text: fullReply });
            } else {
                const fullHistory = [
                    ...priorHistory,
                    { role: "user", content: cleanContent },
                ];
                const aiStart = Date.now();
                try {
                    fullReply = await streamAIResponse(
                        fullHistory,
                        conversation.category,
                        (chunkText) => {
                            sendEvent("chunk", { text: chunkText });
                        }
                    );
                    logAIRequest({
                        userId: req.user.userId,
                        category: conversation.category,
                        success: true,
                        latencyMs: Date.now() - aiStart,
                    });
                } catch (aiErr) {
                    logAIRequest({
                        userId: req.user.userId,
                        category: conversation.category,
                        success: false,
                        latencyMs: Date.now() - aiStart,
                        errorCode: classifyErrorCode(aiErr),
                    });
                    throw aiErr;
                }
            }

            const assistantMsgResult = await pool.query(
                `INSERT INTO messages (conversation_id, role, content)
                 VALUES ($1, $2, $3)
                 RETURNING id, conversation_id, role, content, feedback, created_at`,
                [id, "assistant", fullReply]
            );
            const assistantMessage = assistantMsgResult.rows[0];

            const nextTitle =
                conversation.title === "New Chat"
                    ? cleanContent.slice(0, 60) + (cleanContent.length > 60 ? "..." : "")
                    : conversation.title;

            await pool.query(
                `UPDATE conversations
                 SET title = $1, updated_at = NOW()
                 WHERE id = $2`,
                [nextTitle, id]
            );

            sendEvent("done", {
                assistantMessage,
                conversationTitle: nextTitle,
                outOfScope: scope.decision === "reject",
                suggestedCategory: scope.suggestedCategory,
            });
            return res.end();
        } catch (streamError) {
            const message =
                streamError instanceof AIServiceError
                    ? streamError.message
                    : "Failed to stream AI response.";
            sendEvent("error", { message });
            return res.end();
        }
    } catch (error) {
        console.error("Stream message error:", error.message);
        if (!res.headersSent) {
            return res.status(500).json({
                success: false,
                message: "Unable to stream message right now.",
            });
        }
        return res.end();
    }
});

/**
 * PATCH /api/conversations/:id/messages/:messageId/feedback
 * Rate an assistant message (1 for thumbs up, -1 for thumbs down, null to clear).
 */
router.patch("/:id/messages/:messageId/feedback", async (req, res) => {
    try {
        const { id, messageId } = req.params;
        const { feedback } = req.body || {};

        if (!/^\d+$/.test(id) || !/^\d+$/.test(messageId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid conversation or message ID.",
            });
        }

        if (feedback !== 1 && feedback !== -1 && feedback !== null) {
            return res.status(400).json({
                success: false,
                message: "Feedback must be 1, -1, or null.",
            });
        }

        const convResult = await pool.query(
            `SELECT id, user_id FROM conversations WHERE id = $1`,
            [id]
        );

        if (convResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Conversation not found.",
            });
        }

        if (String(convResult.rows[0].user_id) !== String(req.user.userId)) {
            return res.status(403).json({
                success: false,
                message: "You do not have permission to rate messages in this conversation.",
            });
        }

        const msgResult = await pool.query(
            `UPDATE messages
             SET feedback = $1
             WHERE id = $2 AND conversation_id = $3 AND role = 'assistant'
             RETURNING id, conversation_id, role, content, feedback, created_at`,
            [feedback, messageId, id]
        );

        if (msgResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Assistant message not found.",
            });
        }

        return res.status(200).json({
            success: true,
            message: msgResult.rows[0],
        });
    } catch (error) {
        console.error("Message feedback error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to save feedback right now.",
        });
    }
});

/**
 * DELETE /api/conversations/:id
 * Delete a conversation and its messages if it belongs to the authenticated user.
 */
router.delete("/:id", async (req, res) => {
    const { id } = req.params;
    if (!/^\d+$/.test(id)) {
        return res.status(400).json({
            success: false,
            message: "Invalid conversation ID.",
        });
    }

    const client = await pool.connect();
    try {
        await client.query("BEGIN");

        const convResult = await client.query(
            `SELECT id, user_id
             FROM conversations
             WHERE id = $1`,
            [id]
        );

        if (convResult.rows.length === 0) {
            await client.query("ROLLBACK");
            return res.status(404).json({
                success: false,
                message: "Conversation not found.",
            });
        }

        if (String(convResult.rows[0].user_id) !== String(req.user.userId)) {
            await client.query("ROLLBACK");
            return res.status(403).json({
                success: false,
                message: "You do not have permission to delete this conversation.",
            });
        }

        await client.query(
            `DELETE FROM messages WHERE conversation_id = $1`,
            [id]
        );
        await client.query(
            `DELETE FROM conversations WHERE id = $1 AND user_id = $2`,
            [id, req.user.userId]
        );

        await client.query("COMMIT");

        return res.status(200).json({
            success: true,
            message: "Conversation deleted.",
        });
    } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        console.error("Delete conversation error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to delete conversation right now.",
        });
    } finally {
        client.release();
    }
});

module.exports = router;
