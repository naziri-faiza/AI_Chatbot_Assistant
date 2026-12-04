const jwt = require("jsonwebtoken");
const pool = require("../db");
const { isValidCategory } = require("../config/categories");
const { evaluateCategoryScope } = require("../services/categoryGuard");
const { streamAIResponse, AIServiceError } = require("../services/aiService");
const {
    isCategoryEnabled,
    classifyErrorCode,
    logAIRequest,
} = require("../services/telemetryService");

const IDEMPOTENCY_TTL_MS = 5 * 60 * 1000;
const processedClientMessages = new Map();

function cleanupIdempotencyCache() {
    const now = Date.now();
    for (const [key, entry] of processedClientMessages.entries()) {
        if (now > entry.expiresAt) {
            processedClientMessages.delete(key);
        }
    }
}

/**
 * Registers JWT authentication and real-time chat event handlers on Socket.IO.
 * @param {import("socket.io").Server} io
 */
function registerChatSocket(io) {
    io.use(async (socket, next) => {
        const authToken = socket.handshake.auth?.token;
        const headerAuth = socket.handshake.headers?.authorization;
        let token = typeof authToken === "string" ? authToken.trim() : "";

        if (!token && typeof headerAuth === "string" && headerAuth.startsWith("Bearer ")) {
            token = headerAuth.slice(7).trim();
        }

        if (!token) {
            return next(new Error("Authentication token is required."));
        }

        if (!process.env.JWT_SECRET) {
            return next(new Error("Server authentication configuration error."));
        }

        try {
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            if (!decoded || !decoded.userId) {
                return next(new Error("Invalid authentication token."));
            }

            const userResult = await pool.query(
                `SELECT id, role, is_active FROM users WHERE id = $1 LIMIT 1`,
                [decoded.userId]
            );
            const user = userResult.rows[0];
            if (!user) {
                return next(new Error("Authentication account no longer exists."));
            }
            if (!user.is_active) {
                return next(new Error("Account is disabled. Contact an administrator."));
            }

            socket.user = { userId: user.id, role: user.role || "user" };
            return next();
        } catch (err) {
            if (err.name === "TokenExpiredError") {
                return next(new Error("Authentication token has expired."));
            }
            return next(new Error("Invalid authentication token."));
        }
    });

    io.on("connection", (socket) => {
        socket.on("send_message", async (payload = {}) => {
            const {
                conversationId,
                content,
                clientMessageId,
                category: expectedCategory,
            } = payload;
            const convIdStr = String(conversationId || "");

            const emitError = (message) => {
                socket.emit("ai_typing", {
                    conversationId: convIdStr,
                    isTyping: false,
                });
                socket.emit("chat_error", {
                    conversationId: convIdStr,
                    message,
                });
            };

            if (!/^\d+$/.test(convIdStr)) {
                return emitError("Invalid conversation ID.");
            }

            if (typeof content !== "string" || !content.trim()) {
                return emitError("Message content is required.");
            }

            const cleanContent = content.trim();
            if (cleanContent.length > 4000) {
                return emitError("Message content must be 4000 characters or fewer.");
            }

            if (!process.env.GEMINI_API_KEY?.trim()) {
                return emitError("AI service is not configured on the server.");
            }

            cleanupIdempotencyCache();
            const idempotencyKey =
                typeof clientMessageId === "string" && clientMessageId.trim()
                    ? `${socket.user.userId}:${convIdStr}:${clientMessageId.trim()}`
                    : null;

            if (idempotencyKey && processedClientMessages.has(idempotencyKey)) {
                const existing = processedClientMessages.get(idempotencyKey);
                if (existing.status === "processing") {
                    return;
                }
                if (existing.status === "done") {
                    socket.emit("user_message", {
                        conversationId: convIdStr,
                        userMessage: existing.userMessage,
                    });
                    socket.emit("ai_complete", {
                        conversationId: convIdStr,
                        assistantMessage: existing.assistantMessage,
                        conversationTitle: existing.conversationTitle,
                        outOfScope: existing.outOfScope,
                        suggestedCategory: existing.suggestedCategory,
                    });
                    return;
                }
            }

            if (idempotencyKey) {
                processedClientMessages.set(idempotencyKey, {
                    status: "processing",
                    expiresAt: Date.now() + IDEMPOTENCY_TTL_MS,
                });
            }

            try {
                const convResult = await pool.query(
                    `SELECT id, user_id, title, category
                     FROM conversations
                     WHERE id = $1`,
                    [convIdStr]
                );

                if (convResult.rows.length === 0) {
                    if (idempotencyKey) processedClientMessages.delete(idempotencyKey);
                    return emitError("Conversation not found.");
                }

                const conversation = convResult.rows[0];
                if (String(conversation.user_id) !== String(socket.user.userId)) {
                    if (idempotencyKey) processedClientMessages.delete(idempotencyKey);
                    return emitError("You do not have permission to access this conversation.");
                }

                if (!isValidCategory(conversation.category)) {
                    if (idempotencyKey) processedClientMessages.delete(idempotencyKey);
                    return emitError("Conversation has an unsupported category.");
                }

                if (!(await isCategoryEnabled(conversation.category))) {
                    if (idempotencyKey) processedClientMessages.delete(idempotencyKey);
                    return emitError(
                        "This bot category is currently disabled by an administrator."
                    );
                }

                if (
                    expectedCategory !== undefined &&
                    expectedCategory !== conversation.category
                ) {
                    if (idempotencyKey) processedClientMessages.delete(idempotencyKey);
                    return emitError(
                        "Conversation category mismatch. Please stay in the conversation's assigned category."
                    );
                }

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
                    [convIdStr]
                );
                const priorHistory = historyResult.rows;

                socket.emit("ai_typing", {
                    conversationId: convIdStr,
                    isTyping: true,
                });

                const scope = await evaluateCategoryScope(
                    cleanContent,
                    conversation.category,
                    priorHistory
                );

                const userMsgResult = await pool.query(
                    `INSERT INTO messages (conversation_id, role, content)
                     VALUES ($1, $2, $3)
                     RETURNING id, conversation_id, role, content, feedback, created_at`,
                    [convIdStr, "user", cleanContent]
                );
                const userMessage = userMsgResult.rows[0];

                socket.emit("user_message", {
                    conversationId: convIdStr,
                    userMessage,
                });

                let fullReply;
                if (scope.decision === "reject" || scope.decision === "clarify") {
                    fullReply = scope.replyText;
                    socket.emit("ai_chunk", {
                        conversationId: convIdStr,
                        text: fullReply,
                    });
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
                                socket.emit("ai_chunk", {
                                    conversationId: convIdStr,
                                    text: chunkText,
                                });
                            }
                        );
                        logAIRequest({
                            userId: socket.user.userId,
                            category: conversation.category,
                            success: true,
                            latencyMs: Date.now() - aiStart,
                        });
                    } catch (aiErr) {
                        logAIRequest({
                            userId: socket.user.userId,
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
                    [convIdStr, "assistant", fullReply]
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
                    [nextTitle, convIdStr]
                );

                const outOfScope = scope.decision === "reject";

                if (idempotencyKey) {
                    processedClientMessages.set(idempotencyKey, {
                        status: "done",
                        userMessage,
                        assistantMessage,
                        conversationTitle: nextTitle,
                        outOfScope,
                        suggestedCategory: scope.suggestedCategory,
                        expiresAt: Date.now() + IDEMPOTENCY_TTL_MS,
                    });
                }

                socket.emit("ai_typing", {
                    conversationId: convIdStr,
                    isTyping: false,
                });

                socket.emit("ai_complete", {
                    conversationId: convIdStr,
                    assistantMessage,
                    conversationTitle: nextTitle,
                    outOfScope,
                    suggestedCategory: scope.suggestedCategory,
                });
            } catch (error) {
                if (idempotencyKey) processedClientMessages.delete(idempotencyKey);
                const message =
                    error instanceof AIServiceError
                        ? error.message
                        : "Unable to process message right now.";
                console.error("Socket send_message error:", error?.message || error);
                emitError(message);
            }
        });
    });
}

module.exports = registerChatSocket;
