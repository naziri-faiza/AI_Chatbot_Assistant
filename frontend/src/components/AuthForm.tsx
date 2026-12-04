"use client";

import { useState, type FormEvent } from "react";
import { ApiError, loginUser, registerUser } from "@/lib/api";
import type { User } from "@/types/chat";

interface AuthFormProps {
  onSuccess: (user: User, token: string) => void;
}

export default function AuthForm({ onSuccess }: AuthFormProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError("Email and password are required.");
      return;
    }

    if (mode === "register") {
      if (!name.trim()) {
        setError("Name is required.");
        return;
      }
      if (password.length < 8) {
        setError("Password must be at least 8 characters.");
        return;
      }
    }

    setLoading(true);
    try {
      const response =
        mode === "register"
          ? await registerUser({ name: name.trim(), email: cleanEmail, password })
          : await loginUser({ email: cleanEmail, password });

      onSuccess(response.user, response.token);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Something went wrong. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  }

  function switchMode(nextMode: "login" | "register") {
    setMode(nextMode);
    setError(null);
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#FBF8F1] px-4 py-12 text-[#1A2234]">
      <div className="relative w-full max-w-md rounded-2xl border border-[#E5DEC9] bg-white p-8 shadow-[0_18px_45px_-20px_rgba(26,34,52,0.18)]">
        {/* Masking tape accent */}
        <div
          aria-hidden="true"
          className="absolute -top-3 left-1/2 h-6 w-24 -translate-x-1/2 -rotate-1 bg-[#E7D8A8]/85 shadow-xs"
        />

        <div className="mb-6 text-center">
          <div className="mb-2 inline-flex items-center gap-2 text-xs font-medium tracking-wide text-[#B88424]">
            <span className="h-2 w-2 rounded-full bg-[#B88424]" />
            <span>AI Assistant Hub</span>
          </div>
          <h1 className="font-serif text-3xl font-medium tracking-tight text-[#1A2234]">
            {mode === "login" ? "Welcome back" : "Create your account"}
          </h1>
          <div className="mx-auto my-3 h-0.5 w-10 bg-[#C48B28]" />
          <p className="text-sm text-[#6B655B]">
            {mode === "login"
              ? "Sign in to continue your specialized AI conversations"
              : "Register to explore our specialized AI assistants"}
          </p>
        </div>

        <div className="mb-6 grid grid-cols-2 rounded-xl border border-[#E5DEC9] bg-[#F7F2E7] p-1">
          <button
            type="button"
            onClick={() => switchMode("login")}
            className={`rounded-lg py-2 text-sm font-medium transition ${
              mode === "login"
                ? "bg-[#1A2234] text-[#FBF8F1] shadow-xs"
                : "text-[#6B655B] hover:text-[#1A2234]"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => switchMode("register")}
            className={`rounded-lg py-2 text-sm font-medium transition ${
              mode === "register"
                ? "bg-[#1A2234] text-[#FBF8F1] shadow-xs"
                : "text-[#6B655B] hover:text-[#1A2234]"
            }`}
          >
            Register
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && (
            <div>
              <label
                htmlFor="name"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#6B655B]"
              >
                Full Name
              </label>
              <input
                id="name"
                name="name"
                type="text"
                autoComplete="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Johnson"
                className="w-full rounded-xl border border-[#DFD7C2] bg-[#FBF8F1] px-3.5 py-2.5 text-sm text-[#1A2234] placeholder-[#9B9386] focus:border-[#B88424] focus:outline-none focus:ring-1 focus:ring-[#B88424]"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="email"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#6B655B]"
            >
              Email Address
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-[#DFD7C2] bg-[#FBF8F1] px-3.5 py-2.5 text-sm text-[#1A2234] placeholder-[#9B9386] focus:border-[#B88424] focus:outline-none focus:ring-1 focus:ring-[#B88424]"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#6B655B]"
            >
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={
                mode === "register" ? "Minimum 8 characters" : "Enter password"
              }
              className="w-full rounded-xl border border-[#DFD7C2] bg-[#FBF8F1] px-3.5 py-2.5 text-sm text-[#1A2234] placeholder-[#9B9386] focus:border-[#B88424] focus:outline-none focus:ring-1 focus:ring-[#B88424]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full cursor-pointer rounded-xl bg-[#1A2234] px-4 py-3 text-sm font-medium text-[#FBF8F1] transition hover:bg-[#2A354D] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading
              ? mode === "login"
                ? "Signing in..."
                : "Creating account..."
              : mode === "login"
              ? "Sign In →"
              : "Create Account →"}
          </button>
        </form>
      </div>
    </div>
  );
}
