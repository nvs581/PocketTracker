"use client";

import { useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";

export default function LoginPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGoogleLogin() {
    setLoading(true);
    setError(null);
    try {
      await authClient.signIn.social({
        provider: "google",
        callbackURL: "/",
      });
    } catch {
      setError("Google Sign-In is not configured on this instance. You can still use Local Mode.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen w-full bg-[#09090b] text-zinc-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-[#111115] p-6 sm:p-8 ring-1 ring-white/[0.08] shadow-2xl space-y-6">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 font-semibold text-lg ring-1 ring-emerald-500/30">
            P
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-white">PocketTracker</h1>
            <p className="text-xs text-zinc-400">Personal finance workspace · Optional cloud sync</p>
          </div>
        </div>

        <div className="space-y-3">
          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleLogin}
            className="w-full flex items-center justify-center gap-2.5 rounded-2xl bg-white text-zinc-950 font-medium text-sm py-3 px-4 hover:bg-zinc-200 transition-colors disabled:opacity-60"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
              <path fill="#34A853" d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z" />
              <path fill="#FBBC05" d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z" />
              <path fill="#EA4335" d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
            </svg>
            {loading ? "Redirecting to Google..." : "Continue with Google"}
          </button>

          {error && (
            <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-xs text-rose-300 ring-1 ring-rose-500/20">
              {error}
            </p>
          )}
        </div>

        <div className="border-t border-white/[0.06] pt-4 text-center">
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-xl px-4 py-2 text-xs font-medium text-emerald-400 hover:bg-emerald-500/10 transition-colors"
          >
            Continue without signing in (Local Browser Mode) →
          </Link>
        </div>
      </div>
    </div>
  );
}
