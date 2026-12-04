"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { io, type Socket } from "socket.io-client";
import {
  ApiError,
  createConversation,
  deleteConversation,
  getConversationMessages,
  getConversations,
  rateMessage,
} from "@/lib/api";
import { CATEGORIES_LIST, CATEGORY_MAP } from "@/lib/categories";
import MarkdownMessage from "@/components/MarkdownMessage";
import type { ChatCategory, Conversation, Message, User } from "@/types/chat";

interface ChatAppProps {
  user: User;
  token: string;
  category: ChatCategory;
  onLogout: (reason?: string) => void;
}

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";
const THEME_KEY = "chatbot_theme";

type ConnectionStatus = "connecting" | "connected" | "reconnecting" | "disconnected";

export default function ChatApp({
  user,
  token,
  category,
  onLogout,
}: ChatAppProps) {
  const router = useRouter();
  const categoryMeta = CATEGORY_MAP[category];

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [aiTyping, setAiTyping] = useState(false);
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>("connecting");
  const [error, setError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [ratingMsgId, setRatingMsgId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
    }
    return "light";
  });

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const tempIdRef = useRef(0);
  const pendingRef = useRef<{
    convId: string;
    tempUserId: string;
    tempAiId: string;
    originalText: string;
  } | null>(null);

  const isDark = theme === "dark";

  function toggleTheme() {
    const next = isDark ? "light" : "dark";
    setTheme(next);
    if (typeof window !== "undefined") {
      localStorage.setItem(THEME_KEY, next);
    }
  }

  const handleApiError = useCallback(
    (err: unknown, fallback: string) => {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          onLogout("Your session expired. Please sign in again.");
          return;
        }
        setError(err.message);
      } else {
        setError(fallback);
      }
    },
    [onLogout]
  );

  // Establish authenticated Socket.IO connection
  useEffect(() => {
    const socket = io(API_BASE_URL, {
      auth: { token },
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      setConnectionStatus("connected");
    });

    socket.on("disconnect", (reason) => {
      if (reason === "io client disconnect") {
        setConnectionStatus("disconnected");
      } else {
        setConnectionStatus("reconnecting");
      }
    });

    socket.io.on("reconnect_attempt", () => {
      setConnectionStatus("reconnecting");
    });

    socket.io.on("reconnect_failed", () => {
      setConnectionStatus("disconnected");
      setError("Lost connection to the chat server. Please refresh or retry.");
    });

    socket.on("connect_error", (err) => {
      const msg = err?.message || "";
      if (
        msg.toLowerCase().includes("authentication") ||
        msg.toLowerCase().includes("token")
      ) {
        onLogout(msg);
        return;
      }
      setConnectionStatus("disconnected");
    });

    socket.on("user_message", ({ conversationId, userMessage }) => {
      const pending = pendingRef.current;
      if (!pending || String(conversationId) !== String(pending.convId)) return;

      setMessages((prev) =>
        prev.map((m) => (m.id === pending.tempUserId ? userMessage : m))
      );
    });

    socket.on("ai_typing", ({ conversationId, isTyping }) => {
      const pending = pendingRef.current;
      if (!pending || String(conversationId) !== String(pending.convId)) return;
      setAiTyping(Boolean(isTyping));
    });

    socket.on("ai_chunk", ({ conversationId, text }) => {
      const pending = pendingRef.current;
      if (!pending || String(conversationId) !== String(pending.convId)) return;

      setMessages((prev) =>
        prev.map((m) =>
          m.id === pending.tempAiId ? { ...m, content: m.content + text } : m
        )
      );
    });

    socket.on(
      "ai_complete",
      ({ conversationId, assistantMessage, conversationTitle }) => {
        const pending = pendingRef.current;
        if (pending && String(conversationId) === String(pending.convId)) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === pending.tempAiId ? assistantMessage : m
            )
          );
          pendingRef.current = null;
        }

        setConversations((prev) => {
          const updated = prev.map((c) =>
            String(c.id) === String(conversationId)
              ? {
                  ...c,
                  title: conversationTitle || c.title,
                  updated_at: new Date().toISOString(),
                }
              : c
          );
          return updated.sort(
            (a, b) =>
              new Date(b.updated_at).getTime() -
              new Date(a.updated_at).getTime()
          );
        });

        setAiTyping(false);
        setSending(false);
      }
    );

    socket.on("chat_error", ({ message }) => {
      const pending = pendingRef.current;
      if (pending) {
        setMessages((prev) =>
          prev.filter(
            (m) => m.id !== pending.tempUserId && m.id !== pending.tempAiId
          )
        );
        setInput((curr) => curr || pending.originalText);
        setLastFailedPrompt(pending.originalText);
        pendingRef.current = null;
      }
      setAiTyping(false);
      setSending(false);
      setError(message || "Failed to generate AI response.");
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token, onLogout]);

  const loadMessages = useCallback(
    async (convId: string) => {
      setLoadingMessages(true);
      setError(null);
      try {
        const res = await getConversationMessages(token, convId);
        setMessages(res.messages);
      } catch (err) {
        handleApiError(err, "Failed to load conversation messages.");
      } finally {
        setLoadingMessages(false);
      }
    },
    [token, handleApiError]
  );

  // Load conversations strictly for the active category
  useEffect(() => {
    let cancelled = false;
    async function init() {
      setLoadingConvs(true);
      setActiveConvId(null);
      setMessages([]);
      try {
        const res = await getConversations(token, category);
        if (cancelled) return;
        setConversations(res.conversations);
        if (res.conversations.length > 0) {
          const first = res.conversations[0];
          setActiveConvId(first.id);
          await loadMessages(first.id);
        }
      } catch (err) {
        if (!cancelled) {
          handleApiError(err, "Failed to load conversations.");
        }
      } finally {
        if (!cancelled) setLoadingConvs(false);
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [token, category, loadMessages, handleApiError]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, aiTyping]);

  async function handleNewChat() {
    setError(null);
    try {
      const res = await createConversation(token, { category });
      setConversations((prev) => [res.conversation, ...prev]);
      setActiveConvId(res.conversation.id);
      setMessages([]);
      setSidebarOpen(false);
    } catch (err) {
      handleApiError(err, "Could not create a new conversation.");
    }
  }

  async function handleSelectConversation(convId: string) {
    if (convId === activeConvId) {
      setSidebarOpen(false);
      return;
    }
    setActiveConvId(convId);
    setSidebarOpen(false);
    await loadMessages(convId);
  }

  function handleCategoryRouteSwitch(nextCategory: ChatCategory) {
    if (nextCategory === category) return;
    router.push(`/chat/${nextCategory}`);
  }

  async function handleDeleteConversation(convId: string) {
    setError(null);
    try {
      await deleteConversation(token, convId);
      const remaining = conversations.filter((c) => c.id !== convId);
      setConversations(remaining);
      if (activeConvId === convId) {
        if (remaining.length > 0) {
          setActiveConvId(remaining[0].id);
          await loadMessages(remaining[0].id);
        } else {
          setActiveConvId(null);
          setMessages([]);
        }
      }
    } catch (err) {
      handleApiError(err, "Could not delete conversation.");
    }
  }

  async function handleCopyMessage(messageId: string, content: string) {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMsgId(messageId);
      setTimeout(() => {
        setCopiedMsgId((curr) => (curr === messageId ? null : curr));
      }, 1800);
    } catch {
      setError("Could not copy response to clipboard.");
    }
  }

  async function handleRateMessage(messageId: string, nextValue: 1 | -1) {
    if (!activeConvId || messageId.startsWith("temp-") || ratingMsgId) return;
    const currentMsg = messages.find((m) => m.id === messageId);
    const feedbackToSend = currentMsg?.feedback === nextValue ? null : nextValue;

    setRatingMsgId(messageId);
    try {
      const res = await rateMessage(token, activeConvId, messageId, feedbackToSend);
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? res.message : m))
      );
    } catch (err) {
      handleApiError(err, "Could not save message rating.");
    } finally {
      setRatingMsgId(null);
    }
  }

  async function handleSend(overrideText?: string) {
    const text = (overrideText ?? input).trim();
    if (!text || sending) return;

    const socket = socketRef.current;
    if (!socket || !socket.connected) {
      setLastFailedPrompt(text);
      setError("Not connected to real-time server. Please wait a moment and retry.");
      return;
    }

    setError(null);
    setLastFailedPrompt(null);
    setSending(true);
    if (!overrideText) setInput("");

    let targetConvId = activeConvId;

    tempIdRef.current += 1;
    const tempUserId = `temp-user-${tempIdRef.current}`;
    const tempAiId = `temp-ai-${tempIdRef.current}`;
    const clientMessageId = `client-${tempIdRef.current}-${text.length}`;

    try {
      if (!targetConvId) {
        const created = await createConversation(token, { category });
        targetConvId = created.conversation.id;
        setConversations((prev) => [created.conversation, ...prev]);
        setActiveConvId(targetConvId);
      }

      const optimisticUserMsg: Message = {
        id: tempUserId,
        conversation_id: targetConvId,
        role: "user",
        content: text,
        created_at: "",
      };
      const streamingAiMsg: Message = {
        id: tempAiId,
        conversation_id: targetConvId,
        role: "assistant",
        content: "",
        created_at: "",
      };

      pendingRef.current = {
        convId: targetConvId,
        tempUserId,
        tempAiId,
        originalText: text,
      };

      setMessages((prev) => [...prev, optimisticUserMsg, streamingAiMsg]);
      setAiTyping(true);

      socket.emit("send_message", {
        conversationId: targetConvId,
        content: text,
        clientMessageId,
        category,
      });
    } catch (err) {
      pendingRef.current = null;
      setMessages((prev) =>
        prev.filter((m) => m.id !== tempUserId && m.id !== tempAiId)
      );
      if (!overrideText) setInput(text);
      setAiTyping(false);
      setSending(false);
      handleApiError(err, "Failed to send message. Please try again.");
    }
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  const activeConversation = conversations.find((c) => c.id === activeConvId);

  const statusBadge =
    connectionStatus === "connected"
      ? {
          text: "Connected",
          dot: "bg-emerald-400",
          pill: "bg-emerald-500/10 text-emerald-400 ring-emerald-500/20",
        }
      : connectionStatus === "reconnecting" || connectionStatus === "connecting"
      ? {
          text: connectionStatus === "connecting" ? "Connecting..." : "Reconnecting...",
          dot: "bg-amber-400 animate-pulse",
          pill: "bg-amber-500/10 text-amber-400 ring-amber-500/20",
        }
      : {
          text: "Disconnected",
          dot: "bg-red-400",
          pill: "bg-red-500/10 text-red-400 ring-red-500/20",
        };

  return (
    <div
      className={`flex h-screen overflow-hidden transition-colors ${
        isDark
          ? "bg-[#151821] text-[#F4EFE6]"
          : "bg-[#FBF8F1] text-[#1A2234]"
      }`}
    >
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-black/50 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 flex w-72 flex-col border-r transition-transform duration-200 md:static md:translate-x-0 ${
          isDark
            ? "border-[#2A2F3D] bg-[#1B1F2A]"
            : "border-[#E8E1CE] bg-[#F6F1E5]"
        } ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div
          className={`flex items-center justify-between border-b p-4 ${
            isDark ? "border-[#2A2F3D]" : "border-[#E8E1CE]"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-base shadow-xs ${
                isDark ? "bg-[#262C3B]" : "bg-white border border-[#E5DEC9]"
              }`}
            >
              {categoryMeta.icon}
            </div>
            <span className="truncate font-serif text-base font-medium">
              {categoryMeta.name}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1.5 text-[#6B655B] hover:bg-black/5 md:hidden"
            aria-label="Close sidebar"
          >
            ✕
          </button>
        </div>

        <div className="p-3 space-y-2">
          <Link
            href="/dashboard"
            className={`flex w-full items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
              isDark
                ? "border-[#343A4B] text-[#D7D1C5] hover:bg-[#232836]"
                : "border-[#DFD7C2] bg-white text-[#1A2234] hover:bg-[#EFE8D8]"
            }`}
          >
            <span>←</span>
            <span>Back to Dashboard</span>
          </Link>
          <button
            type="button"
            onClick={handleNewChat}
            className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition ${
              isDark
                ? "bg-[#C48B28] text-[#151821] hover:bg-[#D49B38]"
                : "bg-[#1A2234] text-[#FBF8F1] hover:bg-[#2A354D]"
            }`}
          >
            <span>+</span>
            <span>New {categoryMeta.name} Chat</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-1 space-y-1">
          {loadingConvs ? (
            <p className="px-3 py-4 text-xs text-[#6B655B]">
              Loading conversations...
            </p>
          ) : conversations.length === 0 ? (
            <p className="px-3 py-4 text-xs text-[#6B655B]">
              No {categoryMeta.name.toLowerCase()} chats yet. Start one above!
            </p>
          ) : (
            conversations.map((conv) => {
              const isActive = conv.id === activeConvId;
              return (
                <div
                  key={conv.id}
                  className={`group flex items-center gap-1 rounded-xl px-2 py-1.5 transition ${
                    isActive
                      ? isDark
                        ? "bg-[#252B3B] text-[#F4EFE6] ring-1 ring-[#384056]"
                        : "bg-white text-[#1A2234] ring-1 ring-[#DFD7C2] shadow-xs"
                      : isDark
                      ? "text-[#C5BFB2] hover:bg-[#232836]"
                      : "text-[#5C564D] hover:bg-[#ECE5D5]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectConversation(conv.id)}
                    className="min-w-0 flex-1 px-1 py-1 text-left text-sm cursor-pointer"
                  >
                    <div className="truncate font-medium">{conv.title}</div>
                    <div className="mt-0.5 text-xs opacity-65">
                      {new Date(conv.updated_at).toLocaleDateString()}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteConversation(conv.id)}
                    className="shrink-0 cursor-pointer rounded p-1.5 text-xs opacity-60 transition hover:bg-red-500/15 hover:text-red-500 group-hover:opacity-100"
                    aria-label={`Delete ${conv.title}`}
                    title="Delete conversation"
                  >
                    🗑
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div
          className={`border-t p-3 ${
            isDark ? "border-[#2A2F3D]" : "border-[#E8E1CE]"
          }`}
        >
          <div
            className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
              isDark
                ? "border-[#2A2F3D] bg-[#151821]"
                : "border-[#E5DEC9] bg-white"
            }`}
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{user.name}</p>
              <p className="truncate text-xs text-[#6B655B]">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={() => onLogout()}
              className={`shrink-0 cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                isDark
                  ? "border-[#343A4B] text-[#D7D1C5] hover:bg-[#232836]"
                  : "border-[#DFD7C2] text-[#1A2234] hover:bg-[#F3EDE0]"
              }`}
            >
              Logout
            </button>
          </div>
        </div>
      </aside>

      {/* Main chat area */}
      <main className="flex flex-1 flex-col min-w-0">
        <header
          className={`flex items-center justify-between gap-3 border-b px-4 py-3 ${
            isDark
              ? "border-[#2A2F3D] bg-[#1B1F2A]"
              : "border-[#E8E1CE] bg-[#FBF8F1]/90 backdrop-blur"
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className={`rounded-lg border p-2 md:hidden ${
                isDark
                  ? "border-[#343A4B] text-[#D7D1C5] hover:bg-[#232836]"
                  : "border-[#DFD7C2] bg-white text-[#1A2234] hover:bg-[#F3EDE0]"
              }`}
              aria-label="Open sidebar"
            >
              <svg
                className="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4 6h16M4 12h16M4 18h16"
                />
              </svg>
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C48B28]/40 bg-[#C48B28]/10 px-2.5 py-0.5 text-xs font-medium text-[#B88424]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#B88424]" />
                  {categoryMeta.name}
                </span>
                <h1 className="truncate font-serif text-sm sm:text-base font-medium">
                  {activeConversation ? activeConversation.title : "New Chat"}
                </h1>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${statusBadge.pill}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${statusBadge.dot}`} />
              {statusBadge.text}
            </span>

            <label className="sr-only" htmlFor="chat-category">
              Switch Bot
            </label>
            <select
              id="chat-category"
              name="chatCategory"
              value={category}
              onChange={(e) =>
                handleCategoryRouteSwitch(e.target.value as ChatCategory)
              }
              className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-[#B88424] ${
                isDark
                  ? "border-[#343A4B] bg-[#151821] text-[#F4EFE6]"
                  : "border-[#DFD7C2] bg-white text-[#1A2234]"
              }`}
            >
              {CATEGORIES_LIST.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.icon} {cat.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={toggleTheme}
              className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                isDark
                  ? "border-[#343A4B] bg-[#151821] text-[#F4EFE6] hover:bg-[#232836]"
                  : "border-[#DFD7C2] bg-white text-[#1A2234] hover:bg-[#F3EDE0]"
              }`}
              title="Toggle Dark/Light Mode"
            >
              {isDark ? "☀ Light" : "🌙 Dark"}
            </button>
          </div>
        </header>

        {error && (
          <div className="mx-auto mt-3 w-full max-w-3xl px-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-sm text-red-700">
              <span>{error}</span>
              <div className="flex items-center gap-3">
                {lastFailedPrompt && !sending && (
                  <button
                    type="button"
                    onClick={() => handleSend(lastFailedPrompt)}
                    className="cursor-pointer rounded-lg bg-red-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-800"
                  >
                    Retry
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setLastFailedPrompt(null);
                  }}
                  className="cursor-pointer text-xs font-medium hover:underline"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-4 py-6">
          <div className="mx-auto max-w-3xl space-y-4">
            {loadingMessages ? (
              <div className="py-12 text-center text-sm text-[#6B655B]">
                Loading messages...
              </div>
            ) : messages.length === 0 ? (
              <div className="py-14 text-center">
                <div className="mx-auto mb-3 inline-flex h-16 w-16 -rotate-2 items-center justify-center rounded-sm border border-[#E5DEC9] bg-white text-3xl shadow-sm">
                  {categoryMeta.icon}
                </div>
                <h2 className="font-serif text-2xl font-medium">
                  {categoryMeta.name}
                </h2>
                <div className="mx-auto my-2.5 h-0.5 w-10 bg-[#C48B28]" />
                <p className="text-sm text-[#6B655B]">
                  {categoryMeta.description}
                </p>
                <div className="mt-6 grid gap-3 sm:grid-cols-3">
                  {categoryMeta.starterPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => handleSend(prompt)}
                      disabled={sending}
                      className={`cursor-pointer rounded-xl border p-4 text-left text-xs leading-relaxed transition disabled:opacity-50 ${
                        isDark
                          ? "border-[#2A2F3D] bg-[#1D222E] text-[#D7D1C5] hover:border-[#C48B28]/60"
                          : "border-[#E5DEC9] bg-white text-[#4A453E] shadow-xs hover:border-[#C48B28] hover:bg-[#F7F2E7]"
                      }`}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg, idx) => {
                const isUser = msg.role === "user";
                const isStreamingPlaceholder =
                  sending && !isUser && msg.id.startsWith("temp-ai-");
                const isPersistedAssistant = !isUser && !msg.id.startsWith("temp-");
                const isLastMessage = idx === messages.length - 1;
                const prevUserMsg =
                  idx > 0 && messages[idx - 1]?.role === "user"
                    ? messages[idx - 1].content
                    : null;
                const isScopeRefusal = msg.content.includes("outside my scope");

                return (
                  <div
                    key={msg.id}
                    className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`rounded-2xl px-4 py-3 text-sm ${
                        isUser
                          ? isDark
                            ? "max-w-[85%] sm:max-w-[75%] bg-[#C48B28] text-[#151821] rounded-br-sm whitespace-pre-wrap leading-relaxed"
                            : "max-w-[85%] sm:max-w-[75%] bg-[#1A2234] text-[#FBF8F1] rounded-br-sm whitespace-pre-wrap leading-relaxed"
                          : isDark
                          ? "w-full max-w-[92%] sm:max-w-[85%] border border-[#2A2F3D] bg-[#1D222E] text-[#F4EFE6] rounded-bl-sm"
                          : "w-full max-w-[92%] sm:max-w-[85%] border border-[#E5DEC9] bg-white text-[#1A2234] rounded-bl-sm shadow-xs"
                      }`}
                    >
                      <div className="mb-1.5 text-[11px] font-medium opacity-70">
                        {isUser ? user.name : categoryMeta.name}
                      </div>

                      {isUser ? (
                        <div>{msg.content}</div>
                      ) : msg.content ? (
                        <MarkdownMessage
                          content={msg.content}
                          isDark={isDark}
                          showHealthNote={
                            category === "healthcare" &&
                            isPersistedAssistant &&
                            isLastMessage &&
                            !isScopeRefusal
                          }
                        />
                      ) : (
                        <div className="text-xs opacity-70">
                          {isStreamingPlaceholder ? "AI is typing..." : ""}
                        </div>
                      )}

                      {isPersistedAssistant && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5DEC9]/50 pt-2">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleRateMessage(msg.id, 1)}
                              disabled={ratingMsgId === msg.id}
                              aria-label="Mark response as helpful"
                              aria-pressed={msg.feedback === 1}
                              className={`cursor-pointer rounded-md px-2 py-1 text-xs transition ${
                                msg.feedback === 1
                                  ? "bg-emerald-500/20 text-emerald-600 ring-1 ring-emerald-500/40"
                                  : "opacity-65 hover:opacity-100"
                              }`}
                              title="Helpful"
                            >
                              👍
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRateMessage(msg.id, -1)}
                              disabled={ratingMsgId === msg.id}
                              aria-label="Mark response as not helpful"
                              aria-pressed={msg.feedback === -1}
                              className={`cursor-pointer rounded-md px-2 py-1 text-xs transition ${
                                msg.feedback === -1
                                  ? "bg-red-500/20 text-red-600 ring-1 ring-red-500/40"
                                  : "opacity-65 hover:opacity-100"
                              }`}
                              title="Not helpful"
                            >
                              👎
                            </button>
                          </div>

                          <div className="flex items-center gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyMessage(msg.id, msg.content)
                              }
                              className="cursor-pointer rounded-md px-2 py-1 opacity-70 transition hover:bg-black/5 hover:opacity-100"
                              aria-label="Copy response"
                            >
                              {copiedMsgId === msg.id ? "Copied ✓" : "Copy"}
                            </button>
                            {isLastMessage && prevUserMsg && !sending && (
                              <button
                                type="button"
                                onClick={() => handleSend(prevUserMsg)}
                                className="cursor-pointer rounded-md px-2 py-1 opacity-70 transition hover:bg-black/5 hover:opacity-100"
                                aria-label="Retry last prompt"
                              >
                                ↻ Retry
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {!sending &&
              messages.length > 0 &&
              messages[messages.length - 1]?.role === "assistant" &&
              !messages[messages.length - 1]?.id.startsWith("temp-") && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {categoryMeta.followUpPrompts.map((followUp) => (
                    <button
                      key={followUp}
                      type="button"
                      onClick={() => handleSend(followUp)}
                      className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs transition ${
                        isDark
                          ? "border-[#2A2F3D] bg-[#1D222E] text-[#D7D1C5] hover:border-[#C48B28]/60"
                          : "border-[#DFD7C2] bg-white text-[#5C564D] hover:border-[#C48B28] hover:bg-[#F7F2E7] hover:text-[#1A2234]"
                      }`}
                    >
                      {followUp}
                    </button>
                  ))}
                </div>
              )}

            {aiTyping && (
              <div className="flex items-center gap-2 text-xs text-[#6B655B] pl-2">
                <span className="h-2 w-2 animate-bounce rounded-full bg-[#B88424] [animation-delay:-0.3s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-[#B88424] [animation-delay:-0.15s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-[#B88424]" />
                <span>{categoryMeta.name} is generating a response...</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </div>

        <div
          className={`border-t p-4 ${
            isDark
              ? "border-[#2A2F3D] bg-[#1B1F2A]"
              : "border-[#E8E1CE] bg-[#FBF8F1]"
          }`}
        >
          <div className="mx-auto flex max-w-3xl items-end gap-3">
            <textarea
              id="chat-message-input"
              name="message"
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={`Ask ${categoryMeta.name}... (Enter to send, Shift+Enter for new line)`}
              disabled={sending}
              className={`max-h-36 flex-1 resize-none rounded-xl border px-4 py-3 text-sm focus:border-[#B88424] focus:outline-none focus:ring-1 focus:ring-[#B88424] disabled:opacity-60 ${
                isDark
                  ? "border-[#343A4B] bg-[#151821] text-[#F4EFE6] placeholder-[#7B756B]"
                  : "border-[#DFD7C2] bg-white text-[#1A2234] placeholder-[#9B9386]"
              }`}
            />
            <button
              type="button"
              onClick={() => handleSend()}
              disabled={sending || !input.trim()}
              className={`shrink-0 cursor-pointer rounded-xl px-5 py-3 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
                isDark
                  ? "bg-[#C48B28] text-[#151821] hover:bg-[#D49B38]"
                  : "bg-[#1A2234] text-[#FBF8F1] hover:bg-[#2A354D]"
              }`}
            >
              {sending ? "Sending..." : "Send →"}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
