"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AuthForm from "@/components/AuthForm";
import { readStoredAuth, saveStoredAuth, useIsClient } from "@/lib/auth";
import type { User } from "@/types/chat";

function LoginGate() {
  const router = useRouter();
  const [auth] = useState(readStoredAuth);
  const [notice] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    const params = new URLSearchParams(window.location.search);
    return params.get("reason");
  });

  useEffect(() => {
    if (auth.user && auth.token) {
      router.replace("/dashboard");
    }
  }, [auth, router]);

  function handleAuthSuccess(nextUser: User, nextToken: string) {
    saveStoredAuth(nextUser, nextToken);
    router.replace("/dashboard");
  }

  if (auth.user && auth.token) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-400 text-sm">
        Redirecting to dashboard...
      </div>
    );
  }

  return (
    <div>
      {notice && (
        <div className="fixed top-4 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-amber-500/40 bg-amber-500/15 px-4 py-2 text-sm text-amber-200 shadow-lg">
          {notice}
        </div>
      )}
      <AuthForm onSuccess={handleAuthSuccess} />
    </div>
  );
}

export default function Home() {
  const isClient = useIsClient();

  if (!isClient) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-400 text-sm">
        Loading...
      </div>
    );
  }

  return <LoginGate />;
}
