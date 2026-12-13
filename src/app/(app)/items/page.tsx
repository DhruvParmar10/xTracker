import { requireMember } from "@/lib/auth";

export default async function ItemsPage() {
  await requireMember();

  return (
    <section className="space-y-2">
      <h1 className="text-2xl font-semibold tracking-tight">Items</h1>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Tracked household items will be implemented in Phase 2.
      </p>
    </section>
  );
}
