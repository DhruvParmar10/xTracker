import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { LogOutIcon } from "lucide-react";
import { signOutAction } from "@/app/(auth)/actions";
import { AppShellNav } from "@/components/app-shell-nav";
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
    <div className="flex min-h-screen w-full flex-col bg-[#f4f7fc] text-slate-900">
      <header className="sticky top-0 z-30 w-full border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="flex w-full items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6">
            <Link
              href="/dashboard"
              className="flex shrink-0 items-center gap-2.5"
            >
              <div className="flex size-9 items-center justify-center rounded-xl bg-slate-950 font-heading text-xs font-bold tracking-tight text-white shadow-xs">
                DX
              </div>
              <div className="hidden sm:block">
                <div className="font-heading text-sm font-bold tracking-tight text-slate-950">
                  Documents Tracker
                </div>
              </div>
            </Link>

            <div className="hidden md:block">
              <AppShellNav isAdmin={isAdmin} variant="topnav" />
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-full border border-slate-200/80 bg-slate-50/90 py-1 pr-3 pl-1.5">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#d6f55d] text-[11px] font-bold text-slate-950">
                {initials || "M"}
              </span>
              <span className="text-xs font-semibold text-slate-900">
                {member.name}
              </span>
              <span className="hidden rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700 capitalize sm:inline-flex">
                {member.role}
              </span>
            </div>

            <form action={signOutAction}>
              <Button
                type="submit"
                size="sm"
                variant="outline"
                className="rounded-full border-slate-200/90 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-950"
              >
                <LogOutIcon className="size-3.5" />
                <span className="hidden sm:inline">Sign out</span>
              </Button>
            </form>
          </div>
        </div>

        <div className="border-t border-slate-100 px-4 py-2 md:hidden">
          <AppShellNav isAdmin={isAdmin} variant="mobile" />
        </div>
      </header>

      <main className="w-full flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
        {children}
      </main>
    </div>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen w-full items-center justify-center bg-[#f4f7fc] text-sm text-slate-500">
          Loading workspace…
        </div>
      }
    >
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}
