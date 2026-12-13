"use client";

import { useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { sanitizeNextPath } from "@/lib/auth/paths";

const emptySubscribe = () => () => {};

const ERROR_MESSAGES: Record<string, string> = {
  not_invited: "This email hasn’t been invited.",
  auth_mismatch: "This email is already linked to a different account.",
  missing_email: "Your sign-in account did not provide an email address.",
  auth_failed:
    "Could not verify the sign-in link. Please request a new magic link.",
};

export function LoginForm() {
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const searchParams = useSearchParams();
  const errorParam = searchParams.get("error");
  const nextPath = sanitizeNextPath(searchParams.get("next"));

  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<
    "idle" | "submitting" | "sent" | "error"
  >("idle");
  const [formError, setFormError] = useState<string | null>(null);

  const queryError = errorParam
    ? (ERROR_MESSAGES[errorParam] ?? ERROR_MESSAGES.auth_failed)
    : null;
  const visibleError = formError ?? queryError;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = email.trim().toLowerCase();
    if (!trimmed) {
      setFormError("Please enter your email address.");
      setStatus("error");
      return;
    }

    setStatus("submitting");
    setFormError(null);

    try {
      const supabase = createSupabaseBrowserClient();
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      if (nextPath !== "/dashboard") {
        callbackUrl.searchParams.set("next", nextPath);
      }

      const { error } = await supabase.auth.signInWithOtp({
        email: trimmed,
        options: {
          emailRedirectTo: callbackUrl.toString(),
        },
      });

      if (error) {
        setFormError(error.message);
        setStatus("error");
        return;
      }

      setStatus("sent");
    } catch {
      setFormError(
        "Sign-in is not configured yet. Check your Supabase environment variables."
      );
      setStatus("error");
    }
  }

  if (!isMounted) {
    return (
      <div className="h-32 animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-800" />
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {visibleError ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200"
        >
          {visibleError}
        </div>
      ) : null}

      {status === "sent" ? (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200"
        >
          Magic link sent to <span className="font-medium">{email.trim()}</span>
          . Check your inbox to sign in.
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label
          htmlFor="email"
          className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
        >
          Email address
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
          className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-zinc-300"
        />
      </div>

      <button
        type="submit"
        disabled={status === "submitting"}
        className="w-full rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
      >
        {status === "submitting" ? "Sending magic link…" : "Send magic link"}
      </button>
    </form>
  );
}
