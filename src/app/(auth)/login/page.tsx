import { Suspense } from "react";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-1 items-center justify-center bg-zinc-50 px-4 py-12 dark:bg-zinc-950">
      <main className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-6 space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            Family Expiry Tracker
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Invite-only sign in. Enter your household email to receive a magic
            link.
          </p>
        </div>
        <Suspense
          fallback={
            <div className="h-32 animate-pulse rounded-lg bg-zinc-100" />
          }
        >
          <LoginForm />
        </Suspense>
      </main>
    </div>
  );
}
