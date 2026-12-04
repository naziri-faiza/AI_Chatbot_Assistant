"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import ChatApp from "@/components/ChatApp";
import { clearStoredAuth, readStoredAuth, useIsClient } from "@/lib/auth";
import { isValidCategory } from "@/lib/categories";

function CategoryChatContent() {
  const params = useParams<{ category: string }>();
  const router = useRouter();
  const [auth, setAuth] = useState(readStoredAuth);

  const rawCategory = String(params?.category || "").toLowerCase();

  useEffect(() => {
    if (!auth.user || !auth.token) {
      router.replace("/");
    }
  }, [auth, router]);

  function handleLogout(reason?: string) {
    clearStoredAuth();
    setAuth({ user: null, token: null });
    const query = reason ? `?reason=${encodeURIComponent(reason)}` : "";
    router.replace(`/${query}`);
  }

  if (!auth.user || !auth.token) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-400 text-sm">
        Checking authentication...
      </div>
    );
  }

  if (!isValidCategory(rawCategory)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FBF8F1] px-4 text-[#1A2234]">
        <div className="max-w-md rounded-2xl border border-[#E5DEC9] bg-white p-8 text-center shadow-lg">
          <h1 className="font-serif text-2xl font-medium">Invalid Bot Category</h1>
          <div className="mx-auto my-3 h-0.5 w-10 bg-[#C48B28]" />
          <p className="text-sm text-[#6B655B]">
            &ldquo;{rawCategory}&rdquo; is not a supported chatbot category.
          </p>
          <Link
            href="/dashboard"
            className="mt-6 inline-flex rounded-xl bg-[#1A2234] px-5 py-2.5 text-sm font-medium text-[#FBF8F1] transition hover:bg-[#2A354D]"
          >
            ← Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <ChatApp
      user={auth.user}
      token={auth.token}
      category={rawCategory}
      onLogout={handleLogout}
    />
  );
}

export default function CategoryChatPage() {
  const isClient = useIsClient();

  if (!isClient) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-400 text-sm">
        Loading...
      </div>
    );
  }

  return <CategoryChatContent />;
}
