"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { clearStoredAuth, readStoredAuth, useIsClient } from "@/lib/auth";
import { CATEGORIES_LIST } from "@/lib/categories";

const THEME_KEY = "chatbot_theme";

const CARD_SWATCHES: Record<string, { bg: string; tag: string }> = {
  healthcare: { bg: "bg-[#E9EFEA]", tag: "Wellness & Care" },
  finance: { bg: "bg-[#F3ECD9]", tag: "Money & Literacy" },
  education: { bg: "bg-[#E6ECF2]", tag: "Study & Concepts" },
  technology: { bg: "bg-[#EAE8F2]", tag: "Code & Systems" },
  general: { bg: "bg-[#F2EAE6]", tag: "Everyday Help" },
};

function DashboardContent() {
  const router = useRouter();
  const [auth] = useState(readStoredAuth);
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
    }
    return "light";
  });

  useEffect(() => {
    if (!auth.user || !auth.token) {
      router.replace("/");
    }
  }, [auth, router]);

  function handleLogout() {
    clearStoredAuth();
    router.replace("/");
  }

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    if (typeof window !== "undefined") {
      localStorage.setItem(THEME_KEY, next);
    }
  }

  if (!auth.user || !auth.token) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FBF8F1] text-[#6B655B] text-sm">
        Checking authentication...
      </div>
    );
  }

  const isDark = theme === "dark";

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors ${
        isDark
          ? "bg-[#151821] text-[#F4EFE6]"
          : "bg-[#FBF8F1] text-[#1A2234]"
      }`}
    >
      <header
        className={`border-b px-4 sm:px-8 py-4 ${
          isDark
            ? "border-[#2A2F3D] bg-[#1B1F2A]"
            : "border-[#E8E1CE] bg-[#FBF8F1]/90 backdrop-blur"
        }`}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-lg font-serif text-base font-semibold ${
                isDark
                  ? "bg-[#C48B28] text-[#151821]"
                  : "bg-[#1A2234] text-[#FBF8F1]"
              }`}
            >
              A
            </div>
            <div>
              <h1 className="font-serif text-lg font-medium tracking-tight">
                AI Assistant Hub
              </h1>
              <p
                className={`text-xs ${
                  isDark ? "text-[#A7A296]" : "text-[#6B655B]"
                }`}
              >
                Signed in as {auth.user.name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {auth.user.role === "admin" && (
              <Link
                href="/admin"
                className="rounded-lg bg-[#B88424] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#9E701D]"
              >
                Admin Panel
              </Link>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                isDark
                  ? "border-[#343A4B] bg-[#232836] text-[#F4EFE6] hover:bg-[#2C3244]"
                  : "border-[#DFD7C2] bg-white text-[#1A2234] hover:bg-[#F3EDE0]"
              }`}
            >
              {isDark ? "☀ Light" : "🌙 Dark"}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                isDark
                  ? "border-[#343A4B] text-[#D7D1C5] hover:bg-[#232836]"
                  : "border-[#DFD7C2] bg-white text-[#1A2234] hover:bg-[#F3EDE0]"
              }`}
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-8 py-12">
        <div className="mb-10 max-w-2xl">
          <div className="mb-2 inline-flex items-center gap-2 text-xs font-medium tracking-wide text-[#B88424]">
            <span className="h-2 w-2 rounded-full bg-[#B88424]" />
            <span>Specialized AI Directory</span>
          </div>
          <h2 className="font-serif text-3xl sm:text-4xl font-medium tracking-tight">
            Choose a Specialized AI Bot
          </h2>
          <div className="my-3 h-0.5 w-12 bg-[#C48B28]" />
          <p
            className={`text-sm sm:text-base ${
              isDark ? "text-[#B6B0A4]" : "text-[#6B655B]"
            }`}
          >
            Each assistant is scoped to its own domain so you get focused,
            reliable, and safe answers.
          </p>
        </div>

        <div className="grid gap-7 md:grid-cols-2">
          {CATEGORIES_LIST.map((cat) => {
            const swatch = CARD_SWATCHES[cat.id] || {
              bg: "bg-[#EFEAE0]",
              tag: "Assistant",
            };
            return (
              <Link
                key={cat.id}
                href={`/chat/${cat.id}`}
                className={`group relative flex cursor-pointer flex-col sm:flex-row items-center gap-6 rounded-2xl border p-6 transition hover:-translate-y-0.5 ${
                  isDark
                    ? "border-[#2A2F3D] bg-[#1D222E] hover:border-[#C48B28]/50"
                    : "border-[#E8E1CE] bg-[#F7F2E7]/75 shadow-[0_12px_32px_-20px_rgba(26,34,52,0.22)] hover:border-[#C48B28]/60 hover:bg-[#F5EFE2]"
                }`}
              >
                {/* Polaroid tilted visual frame */}
                <div className="relative shrink-0">
                  <div
                    aria-hidden="true"
                    className="absolute -top-2.5 left-1/2 z-10 h-5 w-14 -translate-x-1/2 rotate-1 bg-[#E7D8A8]/85 shadow-xs"
                  />
                  <div
                    className={`w-36 -rotate-2 rounded-sm p-2 pb-5 shadow-md transition group-hover:rotate-0 ${
                      isDark ? "bg-[#EAE4D7]" : "bg-white"
                    }`}
                  >
                    <div
                      className={`flex h-28 w-full items-center justify-center rounded-xs text-5xl ${swatch.bg}`}
                    >
                      <span aria-hidden="true">{cat.icon}</span>
                    </div>
                  </div>
                </div>

                {/* Editorial content */}
                <div className="flex flex-1 flex-col justify-between self-stretch text-center sm:text-left">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B88424]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#B88424]" />
                      <span>{swatch.tag}</span>
                    </div>
                    <h3 className="mt-1.5 font-serif text-2xl font-medium tracking-tight">
                      {cat.name}
                    </h3>
                    <div className="mx-auto sm:mx-0 my-2.5 h-0.5 w-8 bg-[#C48B28]" />
                    <p
                      className={`text-sm leading-relaxed ${
                        isDark ? "text-[#C5BFB2]" : "text-[#5C564D]"
                      }`}
                    >
                      {cat.description}
                    </p>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-[#E0D8C3]/60 pt-3">
                    <span
                      className={`font-serif text-sm ${
                        isDark ? "text-[#D7D1C5]" : "text-[#4A453E]"
                      }`}
                    >
                      Open Chat
                    </span>
                    <span
                      aria-hidden="true"
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-base transition group-hover:translate-x-0.5 ${
                        isDark
                          ? "text-[#F4EFE6] group-hover:bg-[#2C3244]"
                          : "text-[#1A2234] group-hover:bg-[#EAE2D0]"
                      }`}
                    >
                      →
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </main>
    </div>
  );
}

export default function DashboardPage() {
  const isClient = useIsClient();

  if (!isClient) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FBF8F1] text-[#6B655B] text-sm">
        Loading...
      </div>
    );
  }

  return <DashboardContent />;
}
