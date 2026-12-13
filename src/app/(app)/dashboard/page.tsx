import { requireMember } from "@/lib/auth";

export default async function DashboardPage() {
  const member = await requireMember();

  return (
    <section className="space-y-2">
      <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Signed in as {member.name}. Items and expiry bands will be implemented
        in Phase 2.
      </p>
    </section>
  );
}
