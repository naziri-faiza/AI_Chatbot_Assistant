export type ChatCategory =
  | "healthcare"
  | "finance"
  | "education"
  | "technology"
  | "general";

export interface User {
  id: string;
  name: string;
  email: string;
  role?: "user" | "admin";
}

export interface Conversation {
  id: string;
  user_id: string;
  title: string;
  category: ChatCategory;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  role: "user" | "assistant";
  content: string;
  feedback?: 1 | -1 | null;
  created_at: string;
}

export interface AuthResponse {
  success: boolean;
  message: string;
  user: User;
  token: string;
}

export interface ConversationsResponse {
  success: boolean;
  conversations: Conversation[];
}

export interface CreateConversationResponse {
  success: boolean;
  conversation: Conversation;
}

export interface MessagesResponse {
  success: boolean;
  conversation: Conversation;
  messages: Message[];
}

export interface SendMessageResponse {
  success: boolean;
  userMessage: Message;
  assistantMessage: Message;
  conversationTitle?: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface AdminOverview {
  users: {
    total_users: number;
    active_users: number;
    admin_users: number;
  };
  conversations: number;
  messages: number;
  ai: {
    total_requests: number;
    successful_requests: number;
    failed_requests: number;
    avg_latency_ms: number;
    total_tokens: number;
  };
  feedback: {
    helpful: number;
    not_helpful: number;
  };
  categories: Array<{
    category: ChatCategory;
    name: string;
    is_enabled: boolean;
    conversations: number;
    messages: number;
    ai_requests: number;
  }>;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: "user" | "admin";
  is_active: boolean;
  created_at: string;
  conversation_count: number;
}

export interface AdminAILog {
  id: string;
  category: ChatCategory;
  success: boolean;
  latency_ms: number;
  error_code: string | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  total_tokens: number | null;
  created_at: string;
}

export interface AdminCategoryStat {
  id: ChatCategory;
  name: string;
  description: string;
  is_enabled: boolean;
  conversations: number;
  messages: number;
  helpful_count: number;
  not_helpful_count: number;
  updated_at: string;
}
