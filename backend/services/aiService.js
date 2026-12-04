const { GoogleGenAI } = require("@google/genai");
const { CATEGORIES, getCategoryConfig } = require("../config/categories");

const DEFAULT_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const AI_TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS || 30000);
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 100;

const responseCache = new Map();

class AIServiceError extends Error {
    constructor(message, statusCode = 502) {
        super(message);
        this.name = "AIServiceError";
        this.statusCode = statusCode;
    }
}

function getSystemInstruction(category) {
    return (
        getCategoryConfig(category)?.systemInstruction ||
        CATEGORIES.general.systemInstruction
    );
}

function buildContents(history) {
    return history.map((msg) => ({
        role: msg.role === "assistant" ? "model" : "user",
        parts: [{ text: msg.content }],
    }));
}

function getCacheKey(history, category) {
    if (history.length !== 1) return null;
    return `${category || "general"}::${history[0].content.trim().toLowerCase()}`;
}

function getCachedResponse(key) {
    if (!key) return null;
    const entry = responseCache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
        responseCache.delete(key);
        return null;
    }
    return entry.text;
}

function setCachedResponse(key, text) {
    if (!key || !text) return;
    if (responseCache.size >= MAX_CACHE_ENTRIES) {
        const firstKey = responseCache.keys().next().value;
        responseCache.delete(firstKey);
    }
    responseCache.set(key, {
        text,
        expiresAt: Date.now() + CACHE_TTL_MS,
    });
}

function extractProviderMessage(error) {
    const raw = error?.message;
    if (!raw || typeof raw !== "string") return null;

    try {
        const parsed = JSON.parse(raw);
        if (parsed?.error?.message) {
            return parsed.error.message;
        }
    } catch (_) {
        // Not JSON; return raw message if concise
    }
    return raw;
}

function mapGeminiError(error) {
    if (error instanceof AIServiceError) {
        return error;
    }

    const detail = extractProviderMessage(error);
    console.error("Gemini API error:", detail || error);

    const status = error?.status || error?.statusCode;
    const isDev = process.env.NODE_ENV !== "production";
    const devSuffix = isDev && detail ? ` (${detail})` : "";

    if (status === 429) {
        return new AIServiceError(
            `AI rate limit or quota exceeded. Please wait a moment and try again.${devSuffix}`,
            429
        );
    }

    if (status === 401 || status === 403) {
        return new AIServiceError(
            `AI provider authentication failed. Check server API key configuration.${devSuffix}`,
            502
        );
    }

    if (status === 404) {
        return new AIServiceError(
            `Configured AI model "${DEFAULT_MODEL}" was not found or is unavailable.${devSuffix}`,
            502
        );
    }

    if (status === 400) {
        return new AIServiceError(
            `AI provider rejected the request or API key.${devSuffix}`,
            502
        );
    }

    const code = error?.code || error?.cause?.code;
    if (
        code === "ENOTFOUND" ||
        code === "ECONNREFUSED" ||
        code === "ETIMEDOUT" ||
        (typeof detail === "string" && detail.toLowerCase().includes("fetch failed"))
    ) {
        return new AIServiceError(
            `Unable to reach the AI provider network.${devSuffix}`,
            503
        );
    }

    return new AIServiceError(
        `Failed to generate AI response. Please try again.${devSuffix}`,
        502
    );
}

/**
 * Generates an AI reply using Google Gemini from the conversation message history.
 * @param {Array<{role: string, content: string}>} history
 * @param {string} [category]
 * @returns {Promise<string>}
 */
async function generateAIResponse(history, category = "general") {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
        throw new AIServiceError(
            "AI service is not configured on the server.",
            503
        );
    }

    const cacheKey = getCacheKey(history, category);
    const cached = getCachedResponse(cacheKey);
    if (cached) {
        return cached;
    }

    const ai = new GoogleGenAI({ apiKey });
    const contents = buildContents(history);

    const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => {
            reject(
                new AIServiceError(
                    "AI provider timed out. Please try again.",
                    504
                )
            );
        }, AI_TIMEOUT_MS);
    });

    try {
        const response = await Promise.race([
            ai.models.generateContent({
                model: DEFAULT_MODEL,
                contents,
                config: {
                    systemInstruction: getSystemInstruction(category),
                },
            }),
            timeoutPromise,
        ]);

        const text = response?.text?.trim();
        if (!text) {
            throw new AIServiceError(
                "AI provider returned an empty response.",
                502
            );
        }

        setCachedResponse(cacheKey, text);
        return text;
    } catch (error) {
        throw mapGeminiError(error);
    }
}

/**
 * Streams an AI reply chunk-by-chunk using Google Gemini.
 * @param {Array<{role: string, content: string}>} history
 * @param {string} category
 * @param {(chunkText: string) => void} onChunk
 * @returns {Promise<string>}
 */
async function streamAIResponse(history, category = "general", onChunk) {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
        throw new AIServiceError(
            "AI service is not configured on the server.",
            503
        );
    }

    const cacheKey = getCacheKey(history, category);
    const cached = getCachedResponse(cacheKey);
    if (cached) {
        onChunk(cached);
        return cached;
    }

    const ai = new GoogleGenAI({ apiKey });
    const contents = buildContents(history);

    try {
        const stream = await ai.models.generateContentStream({
            model: DEFAULT_MODEL,
            contents,
            config: {
                systemInstruction: getSystemInstruction(category),
            },
        });

        let fullText = "";
        for await (const chunk of stream) {
            const chunkText = chunk?.text || "";
            if (chunkText) {
                fullText += chunkText;
                onChunk(chunkText);
            }
        }

        const trimmed = fullText.trim();
        if (!trimmed) {
            throw new AIServiceError(
                "AI provider returned an empty response.",
                502
            );
        }

        setCachedResponse(cacheKey, trimmed);
        return trimmed;
    } catch (error) {
        throw mapGeminiError(error);
    }
}

module.exports = {
    generateAIResponse,
    streamAIResponse,
    AIServiceError,
};
