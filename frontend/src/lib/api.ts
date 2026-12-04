import type {
  AdminAILog,
  AdminCategoryStat,
  AdminOverview,
  AdminUser,
  AuthResponse,
  ChatCategory,
  ConversationsResponse,
  CreateConversationResponse,
  Message,
  MessagesResponse,
  PaginationMeta,
  SendMessageResponse,
} from "@/types/chat";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      "Unable to reach the server. Please make sure the backend is running.",
      0
    );
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new ApiError(
      data?.message || `Request failed with status ${response.status}`,
      response.status
    );
  }

  return data as T;
}

export function registerUser(payload: {
  name: string;
  email: string;
  password: string;
}) {
  return request<AuthResponse>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function loginUser(payload: { email: string; password: string }) {
  return request<AuthResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function getConversations(token: string, category?: ChatCategory) {
  const query = category ? `?category=${encodeURIComponent(category)}` : "";
  return request<ConversationsResponse>(`/api/conversations${query}`, {}, token);
}

export function createConversation(
  token: string,
  options?: { title?: string; category?: ChatCategory }
) {
  return request<CreateConversationResponse>(
    "/api/conversations",
    {
      method: "POST",
      body: JSON.stringify(options || {}),
    },
    token
  );
}

export function updateConversationCategory(
  token: string,
  conversationId: string,
  category: ChatCategory
) {
  return request<CreateConversationResponse>(
    `/api/conversations/${conversationId}`,
    {
      method: "PATCH",
      body: JSON.stringify({ category }),
    },
    token
  );
}

export function getConversationMessages(token: string, conversationId: string) {
  return request<MessagesResponse>(
    `/api/conversations/${conversationId}/messages`,
    {},
    token
  );
}

export function sendMessage(
  token: string,
  conversationId: string,
  content: string
) {
  return request<SendMessageResponse>(
    `/api/conversations/${conversationId}/messages`,
    {
      method: "POST",
      body: JSON.stringify({ content }),
    },
    token
  );
}

export async function sendMessageStream(
  token: string,
  conversationId: string,
  content: string,
  callbacks: {
    onUserMessage?: (msg: Message) => void;
    onChunk: (text: string) => void;
    onDone: (payload: {
      assistantMessage: Message;
      conversationTitle?: string;
    }) => void;
  }
) {
  let response: Response;
  try {
    response = await fetch(
      `${API_BASE_URL}/api/conversations/${conversationId}/messages/stream`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ content }),
      }
    );
  } catch {
    throw new ApiError(
      "Unable to reach the server. Please make sure the backend is running.",
      0
    );
  }

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new ApiError(
      data?.message || `Request failed with status ${response.status}`,
      response.status
    );
  }

  if (!response.body) {
    throw new ApiError("Streaming is not supported by this browser.", 500);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() || "";

    for (const part of parts) {
      const lines = part.split("\n");
      let eventName = "message";
      let dataLine = "";

      for (const line of lines) {
        if (line.startsWith("event: ")) {
          eventName = line.slice(7).trim();
        } else if (line.startsWith("data: ")) {
          dataLine += line.slice(6);
        }
      }

      if (!dataLine) continue;
      const parsed = JSON.parse(dataLine);

      if (eventName === "userMessage" && parsed.userMessage) {
        callbacks.onUserMessage?.(parsed.userMessage);
      } else if (eventName === "chunk" && typeof parsed.text === "string") {
        callbacks.onChunk(parsed.text);
      } else if (eventName === "done") {
        callbacks.onDone(parsed);
      } else if (eventName === "error") {
        throw new ApiError(parsed.message || "Streaming error.", 502);
      }
    }
  }
}

export function rateMessage(
  token: string,
  conversationId: string,
  messageId: string,
  feedback: 1 | -1 | null
) {
  return request<{ success: boolean; message: Message }>(
    `/api/conversations/${conversationId}/messages/${messageId}/feedback`,
    {
      method: "PATCH",
      body: JSON.stringify({ feedback }),
    },
    token
  );
}

export function deleteConversation(token: string, conversationId: string) {
  return request<{ success: boolean; message: string }>(
    `/api/conversations/${conversationId}`,
    {
      method: "DELETE",
    },
    token
  );
}

export function getAdminOverview(token: string) {
  return request<{ success: boolean; overview: AdminOverview }>(
    "/api/admin/overview",
    {},
    token
  );
}

export function getAdminUsers(
  token: string,
  params: { page?: number; limit?: number; search?: string } = {}
) {
  const qs = new URLSearchParams();
  if (params.page) qs.set("page", String(params.page));
  if (params.limit) qs.set("limit", String(params.limit));
  if (params.search) qs.set("search", params.search);
  const query = qs.toString() ? `?${qs.toString()}` : "";
  return request<{
    success: boolean;
    users: AdminUser[];
    pagination: PaginationMeta;
  }>(`/api/admin/users${query}`, {}, token);
}

export function updateAdminUserStatus(
  token: string,
  userId: string,
  is_active: boolean
) {
  return request<{ success: boolean; user: AdminUser }>(
    `/api/admin/users/${userId}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ is_active }),
    },
    token
  );
}

export function getAdminAILogs(
  token: string,
  params: {
    page?: number;
    limit?: number;
    category?: string;
    status?: string;
  } = {}
) {
  const qs = new URLSearchParams();
  if (params.page) qs.set("page", String(params.page));
  if (params.limit) qs.set("limit", String(params.limit));
  if (params.category) qs.set("category", params.category);
  if (params.status) qs.set("status", params.status);
  const query = qs.toString() ? `?${qs.toString()}` : "";
  return request<{
    success: boolean;
    logs: AdminAILog[];
    pagination: PaginationMeta;
  }>(`/api/admin/ai-logs${query}`, {}, token);
}

export function getAdminCategories(token: string) {
  return request<{ success: boolean; categories: AdminCategoryStat[] }>(
    "/api/admin/categories",
    {},
    token
  );
}

export function toggleAdminCategory(
  token: string,
  categoryId: ChatCategory,
  is_enabled: boolean
) {
  return request<{ success: boolean; category: AdminCategoryStat }>(
    `/api/admin/categories/${categoryId}`,
    {
      method: "PATCH",
      body: JSON.stringify({ is_enabled }),
    },
    token
  );
}
