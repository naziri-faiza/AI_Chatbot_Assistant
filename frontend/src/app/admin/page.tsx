"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ApiError,
  getAdminAILogs,
  getAdminCategories,
  getAdminOverview,
  getAdminUsers,
  toggleAdminCategory,
  updateAdminUserStatus,
} from "@/lib/api";
import { clearStoredAuth, readStoredAuth, useIsClient } from "@/lib/auth";
import type {
  AdminAILog,
  AdminCategoryStat,
  AdminOverview,
  AdminUser,
  ChatCategory,
  PaginationMeta,
} from "@/types/chat";

type AdminTab = "overview" | "users" | "ai-logs" | "categories";
const THEME_KEY = "chatbot_theme";

function AdminContent() {
  const router = useRouter();
  const [auth] = useState(readStoredAuth);
  const [tab, setTab] = useState<AdminTab>("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
    }
    return "light";
  });

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [usersPage, setUsersPage] = useState(1);
  const [usersSearch, setUsersSearch] = useState("");
  const [usersPagination, setUsersPagination] = useState<PaginationMeta | null>(null);

  const [logs, setLogs] = useState<AdminAILog[]>([]);
  const [logsPage, setLogsPage] = useState(1);
  const [logsCategory, setLogsCategory] = useState("");
  const [logsStatus, setLogsStatus] = useState("");
  const [logsPagination, setLogsPagination] = useState<PaginationMeta | null>(null);

  const [categories, setCategories] = useState<AdminCategoryStat[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isDark = theme === "dark";

  useEffect(() => {
    if (!auth.user || !auth.token) {
      router.replace("/");
      return;
    }
    if (auth.user.role !== "admin") {
      router.replace("/dashboard");
    }
  }, [auth, router]);

  function toggleTheme() {
    const next = isDark ? "light" : "dark";
    setTheme(next);
    if (typeof window !== "undefined") {
      localStorage.setItem(THEME_KEY, next);
    }
  }

  function handleLogout() {
    clearStoredAuth();
    router.replace("/");
  }

  const handleApiError = useCallback(
    (err: unknown, fallback: string) => {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          clearStoredAuth();
          router.replace("/?reason=Session%20expired");
          return;
        }
        if (err.status === 403) {
          router.replace("/dashboard");
          return;
        }
        setError(err.message);
      } else {
        setError(fallback);
      }
    },
    [router]
  );

  useEffect(() => {
    if (!auth.token || auth.user?.role !== "admin") return;
    let cancelled = false;

    async function fetchTab() {
      if (!cancelled) {
        setLoading(true);
        setError(null);
      }
      try {
        if (tab === "overview") {
          const res = await getAdminOverview(auth.token!);
          if (!cancelled) setOverview(res.overview);
        } else if (tab === "users") {
          const res = await getAdminUsers(auth.token!, {
            page: usersPage,
            limit: 10,
            search: usersSearch,
          });
          if (!cancelled) {
            setUsers(res.users);
            setUsersPagination(res.pagination);
          }
        } else if (tab === "ai-logs") {
          const res = await getAdminAILogs(auth.token!, {
            page: logsPage,
            limit: 15,
            category: logsCategory,
            status: logsStatus,
          });
          if (!cancelled) {
            setLogs(res.logs);
            setLogsPagination(res.pagination);
          }
        } else if (tab === "categories") {
          const res = await getAdminCategories(auth.token!);
          if (!cancelled) setCategories(res.categories);
        }
      } catch (err) {
        if (!cancelled) handleApiError(err, "Failed to load admin data.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void fetchTab();
    return () => {
      cancelled = true;
    };
  }, [
    auth.token,
    auth.user?.role,
    tab,
    usersPage,
    usersSearch,
    logsPage,
    logsCategory,
    logsStatus,
    handleApiError,
  ]);

  async function handleToggleUserStatus(userId: string, nextActive: boolean) {
    if (!auth.token) return;
    setError(null);
    try {
      const res = await updateAdminUserStatus(auth.token, userId, nextActive);
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, is_active: res.user.is_active } : u))
      );
    } catch (err) {
      handleApiError(err, "Unable to update user status.");
    }
  }

  async function handleToggleCategory(catId: ChatCategory, nextEnabled: boolean) {
    if (!auth.token) return;
    setError(null);
    try {
      const res = await toggleAdminCategory(auth.token, catId, nextEnabled);
      setCategories((prev) =>
        prev.map((c) =>
          c.id === catId ? { ...c, is_enabled: res.category.is_enabled } : c
        )
      );
    } catch (err) {
      handleApiError(err, "Unable to update category status.");
    }
  }

  if (!auth.user || !auth.token || auth.user.role !== "admin") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FBF8F1] text-[#6B655B] text-sm">
        Verifying administrator access...
      </div>
    );
  }

  const navItems: { id: AdminTab; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "users", label: "User Management" },
    { id: "ai-logs", label: "AI Monitoring" },
    { id: "categories", label: "Categories & Feedback" },
  ];

  const maxCategoryReqs = Math.max(
    1,
    ...(overview?.categories.map((c) => c.conversations) || [1])
  );

  return (
    <div
      className={`flex min-h-screen ${
        isDark
          ? "bg-[#151821] text-[#F4EFE6]"
          : "bg-[#FBF8F1] text-[#1A2234]"
      }`}
    >
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-black/50 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 flex w-64 flex-col border-r transition-transform duration-200 md:static md:translate-x-0 ${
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
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-[#B88424]">
              Admin Console
            </div>
            <h1 className="font-serif text-lg font-medium">AI Chatbot</h1>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1.5 text-[#6B655B] md:hidden"
            aria-label="Close sidebar"
          >
            ✕
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setSidebarOpen(false);
              }}
              className={`w-full cursor-pointer rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition ${
                tab === item.id
                  ? isDark
                    ? "bg-[#C48B28] text-[#151821]"
                    : "bg-[#1A2234] text-[#FBF8F1]"
                  : isDark
                  ? "text-[#C5BFB2] hover:bg-[#232836]"
                  : "text-[#5C564D] hover:bg-[#ECE5D5]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div
          className={`border-t p-3 space-y-2 ${
            isDark ? "border-[#2A2F3D]" : "border-[#E8E1CE]"
          }`}
        >
          <Link
            href="/dashboard"
            className={`block w-full text-center rounded-xl border px-3 py-2 text-xs font-medium transition ${
              isDark
                ? "border-[#343A4B] text-[#D7D1C5] hover:bg-[#232836]"
                : "border-[#DFD7C2] bg-white text-[#1A2234] hover:bg-[#EFE8D8]"
            }`}
          >
            ← Back to App
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className={`w-full cursor-pointer rounded-xl border px-3 py-2 text-xs font-medium transition ${
              isDark
                ? "border-[#343A4B] text-[#D7D1C5] hover:bg-[#232836]"
                : "border-[#DFD7C2] bg-white text-[#1A2234] hover:bg-[#EFE8D8]"
            }`}
          >
            Logout ({auth.user.name})
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        <header
          className={`flex items-center justify-between border-b px-4 sm:px-8 py-4 ${
            isDark
              ? "border-[#2A2F3D] bg-[#1B1F2A]"
              : "border-[#E8E1CE] bg-[#FBF8F1]"
          }`}
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-[#DFD7C2] p-2 md:hidden"
              aria-label="Open menu"
            >
              ☰
            </button>
            <h2 className="font-serif text-xl font-medium">
              {navItems.find((n) => n.id === tab)?.label}
            </h2>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              isDark
                ? "border-[#343A4B] bg-[#232836] text-[#F4EFE6]"
                : "border-[#DFD7C2] bg-white text-[#1A2234]"
            }`}
          >
            {isDark ? "☀ Light" : "🌙 Dark"}
          </button>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-8">
          {error && (
            <div className="mb-6 flex items-center justify-between rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError(null)}
                className="text-xs font-medium hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {loading ? (
            <div className="py-16 text-center text-sm text-[#6B655B]">
              Loading metrics...
            </div>
          ) : tab === "overview" && overview ? (
            <div className="space-y-8">
              {/* Summary Cards */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  {
                    label: "Registered Users",
                    value: overview.users.total_users,
                    sub: `${overview.users.active_users} active`,
                  },
                  {
                    label: "Conversations",
                    value: overview.conversations,
                    sub: `${overview.messages} total messages`,
                  },
                  {
                    label: "AI Requests",
                    value: overview.ai.total_requests,
                    sub: `${overview.ai.successful_requests} ok · ${overview.ai.failed_requests} failed`,
                  },
                  {
                    label: "Avg AI Latency",
                    value: `${overview.ai.avg_latency_ms} ms`,
                    sub:
                      overview.ai.total_tokens > 0
                        ? `${overview.ai.total_tokens} tokens`
                        : "Real-time DB telemetry",
                  },
                ].map((card) => (
                  <div
                    key={card.label}
                    className={`rounded-2xl border p-5 ${
                      isDark
                        ? "border-[#2A2F3D] bg-[#1D222E]"
                        : "border-[#E5DEC9] bg-white shadow-xs"
                    }`}
                  >
                    <div className="text-xs font-medium uppercase tracking-wider text-[#B88424]">
                      {card.label}
                    </div>
                    <div className="mt-2 font-serif text-3xl font-medium">
                      {card.value}
                    </div>
                    <div className="mt-1 text-xs text-[#6B655B]">{card.sub}</div>
                  </div>
                ))}
              </div>

              {/* Category Chart + Feedback */}
              <div className="grid gap-6 lg:grid-cols-2">
                <div
                  className={`rounded-2xl border p-6 ${
                    isDark
                      ? "border-[#2A2F3D] bg-[#1D222E]"
                      : "border-[#E5DEC9] bg-white shadow-xs"
                  }`}
                >
                  <h3 className="font-serif text-lg font-medium">
                    Conversations by Bot Category
                  </h3>
                  <div className="mt-4 space-y-3">
                    {overview.categories.map((cat) => (
                      <div key={cat.category} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium">{cat.name}</span>
                          <span className="text-[#6B655B]">
                            {cat.conversations} chats · {cat.ai_requests} AI reqs
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E8E1CE]/60">
                          <div
                            className="h-full rounded-full bg-[#C48B28]"
                            style={{
                              width: `${Math.round(
                                (cat.conversations / maxCategoryReqs) * 100
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div
                  className={`rounded-2xl border p-6 ${
                    isDark
                      ? "border-[#2A2F3D] bg-[#1D222E]"
                      : "border-[#E5DEC9] bg-white shadow-xs"
                  }`}
                >
                  <h3 className="font-serif text-lg font-medium">
                    Response Feedback Summary
                  </h3>
                  <div className="mt-6 grid grid-cols-2 gap-4">
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-center">
                      <div className="text-2xl">👍</div>
                      <div className="mt-1 font-serif text-2xl font-medium">
                        {overview.feedback.helpful}
                      </div>
                      <div className="text-xs text-[#6B655B]">Helpful</div>
                    </div>
                    <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-center">
                      <div className="text-2xl">👎</div>
                      <div className="mt-1 font-serif text-2xl font-medium">
                        {overview.feedback.not_helpful}
                      </div>
                      <div className="text-xs text-[#6B655B]">Not Helpful</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : tab === "users" ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <input
                  id="admin-user-search"
                  name="userSearch"
                  type="search"
                  value={usersSearch}
                  onChange={(e) => {
                    setUsersSearch(e.target.value);
                    setUsersPage(1);
                  }}
                  placeholder="Search users by name or email..."
                  className={`w-full max-w-sm rounded-xl border px-3.5 py-2 text-sm focus:border-[#B88424] focus:outline-none ${
                    isDark
                      ? "border-[#343A4B] bg-[#1D222E] text-[#F4EFE6]"
                      : "border-[#DFD7C2] bg-white text-[#1A2234]"
                  }`}
                />
              </div>

              <div className="overflow-x-auto rounded-2xl border border-[#E5DEC9]/70">
                <table className="min-w-full border-collapse text-left text-sm">
                  <thead
                    className={
                      isDark ? "bg-[#1B1F2A]" : "bg-[#F3EDE0] text-[#1A2234]"
                    }
                  >
                    <tr>
                      <th className="px-4 py-3 font-medium">Name</th>
                      <th className="px-4 py-3 font-medium">Email</th>
                      <th className="px-4 py-3 font-medium">Role</th>
                      <th className="px-4 py-3 font-medium">Chats</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-4 py-8 text-center text-[#6B655B]"
                        >
                          No users found.
                        </td>
                      </tr>
                    ) : (
                      users.map((u) => (
                        <tr
                          key={u.id}
                          className="border-t border-[#E5DEC9]/50"
                        >
                          <td className="px-4 py-3 font-medium">{u.name}</td>
                          <td className="px-4 py-3 text-xs">{u.email}</td>
                          <td className="px-4 py-3 text-xs uppercase">
                            {u.role}
                          </td>
                          <td className="px-4 py-3">{u.conversation_count}</td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                u.is_active
                                  ? "bg-emerald-500/15 text-emerald-600"
                                  : "bg-red-500/15 text-red-600"
                              }`}
                            >
                              {u.is_active ? "Active" : "Disabled"}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              disabled={String(u.id) === String(auth.user?.id)}
                              onClick={() =>
                                handleToggleUserStatus(u.id, !u.is_active)
                              }
                              className="cursor-pointer rounded-lg border border-[#DFD7C2] px-2.5 py-1 text-xs font-medium transition hover:bg-[#EFE8D8] disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              {u.is_active ? "Disable" : "Enable"}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {usersPagination && usersPagination.totalPages > 1 && (
                <div className="flex items-center justify-between text-xs">
                  <span>
                    Page {usersPagination.page} of {usersPagination.totalPages}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={usersPage <= 1}
                      onClick={() => setUsersPage((p) => p - 1)}
                      className="rounded-lg border border-[#DFD7C2] px-3 py-1 disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={usersPage >= usersPagination.totalPages}
                      onClick={() => setUsersPage((p) => p + 1)}
                      className="rounded-lg border border-[#DFD7C2] px-3 py-1 disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : tab === "ai-logs" ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-3">
                <select
                  aria-label="Filter logs by category"
                  value={logsCategory}
                  onChange={(e) => {
                    setLogsCategory(e.target.value);
                    setLogsPage(1);
                  }}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                    isDark
                      ? "border-[#343A4B] bg-[#1D222E]"
                      : "border-[#DFD7C2] bg-white"
                  }`}
                >
                  <option value="">All Categories</option>
                  <option value="healthcare">Healthcare</option>
                  <option value="finance">Finance</option>
                  <option value="education">Education</option>
                  <option value="technology">Technology</option>
                  <option value="general">General</option>
                </select>

                <select
                  aria-label="Filter logs by status"
                  value={logsStatus}
                  onChange={(e) => {
                    setLogsStatus(e.target.value);
                    setLogsPage(1);
                  }}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                    isDark
                      ? "border-[#343A4B] bg-[#1D222E]"
                      : "border-[#DFD7C2] bg-white"
                  }`}
                >
                  <option value="">All Statuses</option>
                  <option value="success">Success</option>
                  <option value="failed">Failed</option>
                </select>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-[#E5DEC9]/70">
                <table className="min-w-full border-collapse text-left text-sm">
                  <thead
                    className={
                      isDark ? "bg-[#1B1F2A]" : "bg-[#F3EDE0] text-[#1A2234]"
                    }
                  >
                    <tr>
                      <th className="px-4 py-3 font-medium">Timestamp</th>
                      <th className="px-4 py-3 font-medium">Category</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Latency</th>
                      <th className="px-4 py-3 font-medium">Error Code</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-4 py-8 text-center text-[#6B655B]"
                        >
                          No AI request logs recorded yet.
                        </td>
                      </tr>
                    ) : (
                      logs.map((log) => (
                        <tr
                          key={log.id}
                          className="border-t border-[#E5DEC9]/50"
                        >
                          <td className="px-4 py-3 text-xs">
                            {new Date(log.created_at).toLocaleString()}
                          </td>
                          <td className="px-4 py-3 capitalize">{log.category}</td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                log.success
                                  ? "bg-emerald-500/15 text-emerald-600"
                                  : "bg-red-500/15 text-red-600"
                              }`}
                            >
                              {log.success ? "Success" : "Failed"}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            {log.latency_ms} ms
                          </td>
                          <td className="px-4 py-3 font-mono text-xs">
                            {log.error_code || "—"}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {logsPagination && logsPagination.totalPages > 1 && (
                <div className="flex items-center justify-between text-xs">
                  <span>
                    Page {logsPagination.page} of {logsPagination.totalPages}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={logsPage <= 1}
                      onClick={() => setLogsPage((p) => p - 1)}
                      className="rounded-lg border border-[#DFD7C2] px-3 py-1 disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={logsPage >= logsPagination.totalPages}
                      onClick={() => setLogsPage((p) => p + 1)}
                      className="rounded-lg border border-[#DFD7C2] px-3 py-1 disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className={`flex flex-col justify-between rounded-2xl border p-5 ${
                    isDark
                      ? "border-[#2A2F3D] bg-[#1D222E]"
                      : "border-[#E5DEC9] bg-white shadow-xs"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-serif text-lg font-medium">
                        {cat.name}
                      </h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          cat.is_enabled
                            ? "bg-emerald-500/15 text-emerald-600"
                            : "bg-red-500/15 text-red-600"
                        }`}
                      >
                        {cat.is_enabled ? "Enabled" : "Disabled"}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-[#6B655B]">
                      {cat.description}
                    </p>
                    <div className="mt-4 flex flex-wrap gap-4 text-xs">
                      <span>{cat.conversations} conversations</span>
                      <span>{cat.messages} messages</span>
                      <span>👍 {cat.helpful_count}</span>
                      <span>👎 {cat.not_helpful_count}</span>
                    </div>
                  </div>

                  <div className="mt-4 border-t border-[#E5DEC9]/50 pt-3">
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleCategory(cat.id, !cat.is_enabled)
                      }
                      className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-medium transition ${
                        cat.is_enabled
                          ? "border border-red-300 text-red-700 hover:bg-red-50"
                          : "bg-[#1A2234] text-[#FBF8F1] hover:bg-[#2A354D]"
                      }`}
                    >
                      {cat.is_enabled ? "Disable Category" : "Enable Category"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default function AdminPage() {
  const isClient = useIsClient();

  if (!isClient) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FBF8F1] text-[#6B655B] text-sm">
        Loading...
      </div>
    );
  }

  return <AdminContent />;
}
