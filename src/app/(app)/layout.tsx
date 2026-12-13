import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { LogOutIcon, ShieldCheckIcon } from "lucide-react";
import { signOutAction } from "@/app/(auth)/actions";
import { AppShellNav } from "@/components/app-shell-nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireMember } from "@/lib/auth";

async function AuthenticatedShell({ children }: { children: ReactNode }) {
  const member = await requireMember();
  const isAdmin = member.role === "admin";
  const initials = member.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <div className="min-h-screen bg-[#e9eef5] text-slate-900 md:p-4 lg:p-6">
      <div className="mx-auto flex min-h-screen max-w-[1380px] flex-col overflow-hidden bg-[#f8fafd] md:min-h-[calc(100vh-2rem)] md:flex-row md:rounded-3xl md:border md:border-white/80 md:shadow-[0_20px_60px_-20px_rgba(15,23,42,0.14)] lg:min-h-[calc(100vh-3rem)]">
        {/* Desktop left rail */}
        <aside className="hidden w-60 shrink-0 flex-col justify-between border-r border-slate-200/80 bg-white/95 p-5 md:flex">
          <div className="space-y-8">
            <Link href="/dashboard" className="flex items-center gap-3 px-1">
              <div className="flex size-10 items-center justify-center rounded-xl bg-slate-950 font-heading text-sm font-bold tracking-tight text-white shadow-xs">
                DX
              </div>
              <div>
                <div className="font-heading text-sm font-bold tracking-tight text-slate-950">
                  Documents
                </div>
                <div className="text-[10px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
                  Expiry Tracker
                </div>
              </div>
            </Link>

            <AppShellNav isAdmin={isAdmin} variant="sidebar" />
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-2.5 rounded-2xl bg-[#d6f55d] px-3.5 py-2.5 text-slate-950 shadow-xs">
              <ShieldCheckIcon className="size-4 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold leading-tight">
                  Household Vault
                </div>
                <div className="truncate text-[11px] font-medium text-slate-800/80">
                  Invite-only Gmail access
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-xs font-bold text-blue-700">
                  {initials || "M"}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-slate-900">
                    {member.name}
                  </div>
                  <Badge
                    variant="secondary"
                    className="mt-0.5 h-4 px-1.5 text-[10px] font-medium capitalize"
                  >
                    {member.role}
                  </Badge>
                </div>
              </div>

              <form action={signOutAction}>
                <Button
                  type="submit"
                  variant="ghost"
                  size="icon-sm"
                  title="Sign out"
                  aria-label="Sign out"
                  className="text-slate-500 hover:text-slate-900"
                >
                  <LogOutIcon className="size-4" />
                </Button>
              </form>
            </div>
          </div>
        </aside>

        {/* Mobile header */}
        <header className="border-b border-slate-200/80 bg-white px-4 py-3 md:hidden">
          <div className="flex items-center justify-between gap-3">
            <Link href="/dashboard" className="flex items-center gap-2.5">
              <div className="flex size-8 items-center justify-center rounded-lg bg-slate-950 font-heading text-xs font-bold text-white">
                DX
              </div>
              <span className="font-heading text-sm font-bold text-slate-950">
                Documents Tracker
              </span>
            </Link>
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-600">
                {member.name}
              </span>
              <form action={signOutAction}>
                <Button type="submit" size="xs" variant="outline">
                  Sign out
                </Button>
              </form>
            </div>
          </div>
          <div className="mt-2.5">
            <AppShellNav isAdmin={isAdmin} variant="mobile" />
          </div>
        </header>

        {/* Main content */}
        <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
          {children}
        </main>
      </div>
    </div>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#e9eef5] text-sm text-slate-500">
          Loading workspace…
        </div>
      }
    >
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}
