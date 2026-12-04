import type { ChatCategory } from "@/types/chat";

export interface CategoryMeta {
  id: ChatCategory;
  name: string;
  icon: string;
  description: string;
  accent: string;
  starterPrompts: string[];
  followUpPrompts: string[];
}

export const CATEGORIES_LIST: CategoryMeta[] = [
  {
    id: "healthcare",
    name: "Healthcare Bot",
    icon: "🩺",
    description: "General health information and wellness education.",
    accent: "from-emerald-500/20 to-teal-500/10 border-emerald-500/30",
    starterPrompts: [
      "What are healthy habits to improve daily sleep quality?",
      "Explain the difference between viral and bacterial infections",
      "What nutrients support a balanced vegetarian diet?",
    ],
    followUpPrompts: [
      "When should someone consult a doctor about this?",
      "Summarize the key takeaways in bullet points",
      "What preventive lifestyle habits help?",
    ],
  },
  {
    id: "finance",
    name: "Finance Bot",
    icon: "💰",
    description:
      "Budgeting, saving, financial literacy, and general investment education.",
    accent: "from-amber-500/20 to-yellow-500/10 border-amber-500/30",
    starterPrompts: [
      "How does the 50/30/20 budgeting rule work?",
      "Explain compound interest with a simple example",
      "What is an emergency fund and how should I plan one?",
    ],
    followUpPrompts: [
      "What are the main risks to keep in mind?",
      "Show a simple numeric example",
      "How can a beginner get started safely?",
    ],
  },
  {
    id: "education",
    name: "Education Bot",
    icon: "🎓",
    description: "Academic concepts, explanations, and study assistance.",
    accent: "from-sky-500/20 to-blue-500/10 border-sky-500/30",
    starterPrompts: [
      "Explain Newton's three laws of motion with examples",
      "How can I use active recall to study for exams?",
      "Summarize the causes of the Industrial Revolution",
    ],
    followUpPrompts: [
      "Give me 3 practice questions to test myself",
      "Explain this in simpler terms",
      "Share a real-world analogy",
    ],
  },
  {
    id: "technology",
    name: "Technology Bot",
    icon: "💻",
    description:
      "Programming, debugging, software development, and technical questions.",
    accent: "from-indigo-500/20 to-violet-500/10 border-indigo-500/30",
    starterPrompts: [
      "Explain REST APIs vs GraphQL in simple terms",
      "Write a clean SQL query to find duplicate emails",
      "How does JWT authentication work in Express.js?",
    ],
    followUpPrompts: [
      "Show a concise code example",
      "What edge cases or security risks should I watch for?",
      "How can I test this effectively?",
    ],
  },
  {
    id: "general",
    name: "General Assistant",
    icon: "✨",
    description:
      "Everyday questions that do not fit the other specialized categories.",
    accent: "from-fuchsia-500/20 to-purple-500/10 border-fuchsia-500/30",
    starterPrompts: [
      "Plan a relaxing 2-day weekend itinerary",
      "Give me 5 quick healthy breakfast ideas",
      "Help me write a polite follow-up email",
    ],
    followUpPrompts: [
      "Make this shorter and more concise",
      "Give me 2 alternative options",
      "Turn this into a step-by-step checklist",
    ],
  },
];

export const CATEGORY_MAP: Record<ChatCategory, CategoryMeta> =
  Object.fromEntries(CATEGORIES_LIST.map((c) => [c.id, c])) as Record<
    ChatCategory,
    CategoryMeta
  >;

export function isValidCategory(value: string): value is ChatCategory {
  return value in CATEGORY_MAP;
}
