const { GoogleGenAI } = require("@google/genai");
const { CATEGORIES, isValidCategory } = require("../config/categories");

const CLASSIFIER_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

/**
 * Uses the configured Gemini model to classify whether a user's message belongs
 * in the active specialized category, is ambiguous, or belongs in another category.
 *
 * Returns:
 *   { decision: "allow" | "reject" | "clarify", suggestedCategory: string | null, replyText?: string }
 */
async function evaluateCategoryScope(message, activeCategory, recentHistory = []) {
    const activeConfig = CATEGORIES[activeCategory];
    if (!activeConfig) {
        return {
            decision: "reject",
            suggestedCategory: "general",
            replyText: "Invalid chat category. Please select a valid bot from the dashboard.",
        };
    }

    // General Assistant accepts everyday questions without cross-category rejection
    if (activeCategory === "general") {
        return { decision: "allow", suggestedCategory: "general" };
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
        // Let the main AI service throw its structured 503 missing-key error
        return { decision: "allow", suggestedCategory: activeCategory };
    }

    const ai = new GoogleGenAI({ apiKey });

    const categoryList = Object.values(CATEGORIES)
        .map((c) => `- "${c.id}" (${c.name}): ${c.scopeDescription}`)
        .join("\n");

    const recentContext = recentHistory
        .slice(-4)
        .map((m) => `${m.role}: ${m.content.slice(0, 200)}`)
        .join("\n");

    const classifierPrompt = [
        "You are a strict topic-scope classifier for a multi-bot assistant.",
        `Active bot: "${activeConfig.id}" (${activeConfig.name}) — ${activeConfig.scopeDescription}`,
        "",
        "All available bots:",
        categoryList,
        "",
        recentContext ? `Recent conversation context:\n${recentContext}\n` : "",
        `Latest user message: ${JSON.stringify(message)}`,
        "",
        "Classify the latest user message into JSON with keys:",
        '- "decision": "allow" | "reject" | "clarify"',
        '- "suggestedCategory": one of "healthcare" | "finance" | "education" | "technology" | "general"',
        '- "clarificationQuestion": short 1-sentence question if decision is "clarify", otherwise ""',
        "",
        "Rules:",
        '1. Use "allow" if the message fits the active bot (including follow-ups to recent context or greetings like "hi"/"hello").',
        '2. Use "reject" if the message clearly belongs to a DIFFERENT specialized bot (e.g., investing money in Healthcare Bot, debugging Python in Finance Bot, medical symptoms in Technology Bot) or is clearly unrelated to the active bot.',
        '3. Use "clarify" if the message is genuinely ambiguous and could either fit the active bot or another domain.',
        "Return ONLY valid JSON.",
    ]
        .filter(Boolean)
        .join("\n");

    try {
        const response = await ai.models.generateContent({
            model: CLASSIFIER_MODEL,
            contents: classifierPrompt,
            config: {
                responseMimeType: "application/json",
                temperature: 0,
            },
        });

        const raw = response?.text?.trim();
        if (!raw) {
            return { decision: "allow", suggestedCategory: activeCategory };
        }

        const parsed = JSON.parse(raw);
        const decision = parsed?.decision;
        const suggested = isValidCategory(parsed?.suggestedCategory)
            ? parsed.suggestedCategory
            : "general";

        if (decision === "reject" && suggested !== activeCategory) {
            const targetBot = CATEGORIES[suggested];
            return {
                decision: "reject",
                suggestedCategory: suggested,
                replyText: `I'm your ${activeConfig.name}, so I can help with ${activeConfig.shortDescription.toLowerCase()} This question is outside my scope. Please switch to the ${targetBot.name} for ${targetBot.shortDescription.toLowerCase()}`,
            };
        }

        if (decision === "clarify") {
            const question =
                typeof parsed?.clarificationQuestion === "string" &&
                parsed.clarificationQuestion.trim()
                    ? parsed.clarificationQuestion.trim()
                    : `Could you clarify how your question relates to ${activeConfig.name.toLowerCase()}?`;
            return {
                decision: "clarify",
                suggestedCategory: activeCategory,
                replyText: question,
            };
        }

        return { decision: "allow", suggestedCategory: activeCategory };
    } catch (err) {
        // If classifier fails (e.g. API key / network / quota), let main AI call surface the exact provider error
        console.warn("Category classifier fallback:", err?.message || err);
        return { decision: "allow", suggestedCategory: activeCategory };
    }
}

module.exports = {
    evaluateCategoryScope,
};
