import { Suspense } from "react";
import { requireMember } from "@/lib/auth";

async function DashboardContent() {
  const member = await requireMember();

  return (
    <p className="text-sm text-zinc-600 dark:text-zinc-400">
      Signed in as {member.name}. Items and expiry bands will be implemented in
      Phase 2.
    </p>
  );
}

export default function DashboardPage() {
  return (
    <section className="space-y-2">
      <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
      <Suspense
        fallback={
          <div className="h-5 w-64 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
        }
      >
        <DashboardContent />
      </Suspense>
    </section>
  );
}
