const pool = require("../db");

/**
 * Checks whether a bot category is currently enabled in PostgreSQL.
 * @param {string} categoryId
 * @returns {Promise<boolean>}
 */
async function isCategoryEnabled(categoryId) {
    try {
        const result = await pool.query(
            `SELECT is_enabled FROM bot_categories WHERE id = $1 LIMIT 1`,
            [categoryId]
        );
        if (result.rows.length === 0) return true;
        return Boolean(result.rows[0].is_enabled);
    } catch (error) {
        console.error("Category enabled check error:", error.message);
        return true;
    }
}

/**
 * Maps an error object to a safe, non-sensitive error code for monitoring.
 * @param {any} error
 * @returns {string}
 */
function classifyErrorCode(error) {
    const status = error?.statusCode || error?.status;
    if (status === 503) return "AI_UNCONFIGURED";
    if (status === 504) return "AI_TIMEOUT";
    if (status === 429) return "AI_RATE_LIMIT";
    if (status === 401 || status === 403) return "AI_AUTH_ERROR";
    if (status === 404) return "AI_MODEL_ERROR";
    if (status === 400) return "AI_BAD_REQUEST";
    const msg = String(error?.message || "").toLowerCase();
    if (msg.includes("authentication")) return "AI_AUTH_ERROR";
    if (msg.includes("timed out")) return "AI_TIMEOUT";
    if (msg.includes("rate limit") || msg.includes("quota")) return "AI_RATE_LIMIT";
    if (msg.includes("network") || msg.includes("reach")) return "AI_NETWORK_ERROR";
    return "AI_ERROR";
}

/**
 * Records privacy-safe AI request metrics in PostgreSQL (no message content or secrets).
 */
async function logAIRequest({
    userId,
    category,
    success,
    latencyMs,
    errorCode = null,
    usage = null,
}) {
    try {
        await pool.query(
            `INSERT INTO ai_request_logs
             (user_id, category, success, latency_ms, error_code, prompt_tokens, completion_tokens, total_tokens)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [
                userId || null,
                category || "general",
                Boolean(success),
                Math.max(0, Math.round(latencyMs || 0)),
                errorCode,
                usage?.promptTokens ?? null,
                usage?.completionTokens ?? null,
                usage?.totalTokens ?? null,
            ]
        );
    } catch (err) {
        console.error("Telemetry logging error:", err.message);
    }
}

module.exports = {
    isCategoryEnabled,
    classifyErrorCode,
    logAIRequest,
};
