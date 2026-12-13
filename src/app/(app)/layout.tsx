import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { signOutAction } from "@/app/(auth)/actions";
import { requireMember } from "@/lib/auth";

async function AuthenticatedShell({ children }: { children: ReactNode }) {
  const member = await requireMember();

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50">
      <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-6">
            <Link
              href="/dashboard"
              className="text-base font-semibold tracking-tight"
            >
              Documents Expiry Tracker
            </Link>
            <nav className="flex items-center gap-4 text-sm text-zinc-600 dark:text-zinc-400">
              <Link
                href="/dashboard"
                className="hover:text-zinc-950 dark:hover:text-zinc-50"
              >
                Dashboard
              </Link>
              <Link
                href="/items"
                className="hover:text-zinc-950 dark:hover:text-zinc-50"
              >
                Items
              </Link>
              {member.role === "admin" ? (
                <>
                  <Link
                    href="/members"
                    className="hover:text-zinc-950 dark:hover:text-zinc-50"
                  >
                    Members
                  </Link>
                  <Link
                    href="/categories"
                    className="hover:text-zinc-950 dark:hover:text-zinc-50"
                  >
                    Categories
                  </Link>
                </>
              ) : null}
            </nav>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="text-zinc-600 dark:text-zinc-400">
              {member.name} ({member.role})
            </span>
            <form action={signOutAction}>
              <button
                type="submit"
                className="rounded-md border border-zinc-300 px-2.5 py-1 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
    </div>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-zinc-500">
          Loading…
        </div>
      }
    >
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}
