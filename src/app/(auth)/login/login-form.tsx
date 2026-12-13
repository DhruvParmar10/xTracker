"use client";

import { useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { sanitizeNextPath } from "@/lib/auth/paths";

const emptySubscribe = () => () => {};

const ERROR_MESSAGES: Record<string, string> = {
  not_invited: "This email hasn’t been invited.",
  gmail_required: "Only invited @gmail.com accounts can sign in.",
  auth_mismatch: "This Gmail is already linked to a different Google account.",
  missing_email: "Your Google account did not provide an email address.",
  auth_failed: "Google sign-in could not be completed. Please try again.",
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

  const [isRedirecting, setIsRedirecting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const queryError = errorParam
    ? (ERROR_MESSAGES[errorParam] ?? ERROR_MESSAGES.auth_failed)
    : null;
  const visibleError = formError ?? queryError;

  async function handleGoogleSignIn() {
    setIsRedirecting(true);
    setFormError(null);

    try {
      const supabase = createSupabaseBrowserClient();
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      if (nextPath !== "/dashboard") {
        callbackUrl.searchParams.set("next", nextPath);
      }

      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callbackUrl.toString(),
          queryParams: {
            prompt: "select_account",
          },
        },
      });

      if (error) {
        setFormError(error.message);
        setIsRedirecting(false);
      }
    } catch {
      setFormError(
        "Sign-in is not configured yet. Check your Supabase environment variables."
      );
      setIsRedirecting(false);
    }
  }

  if (!isMounted) {
    return <div className="h-11 animate-pulse rounded-full bg-slate-100" />;
  }

  return (
    <div className="space-y-4">
      {visibleError ? (
        <Alert variant="destructive">
          <AlertDescription>{visibleError}</AlertDescription>
        </Alert>
      ) : null}

      <Button
        type="button"
        size="lg"
        className="h-11 w-full rounded-full bg-blue-600 text-sm font-semibold text-white shadow-[0_10px_24px_-6px_rgba(37,99,235,0.45)] hover:bg-blue-700"
        disabled={isRedirecting}
        onClick={handleGoogleSignIn}
      >
        <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
          <path
            fill="currentColor"
            d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81"
          />
        </svg>
        {isRedirecting ? "Redirecting to Google…" : "Continue with Google"}
      </Button>
    </div>
  );
}
