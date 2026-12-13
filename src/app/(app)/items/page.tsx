import { Suspense } from "react";
import { requireMember } from "@/lib/auth";

async function ItemsContent() {
  await requireMember();

  return (
    <p className="text-sm text-zinc-600 dark:text-zinc-400">
      Tracked household items will be implemented in Phase 2.
    </p>
  );
}

export default function ItemsPage() {
  return (
    <section className="space-y-2">
      <h1 className="text-2xl font-semibold tracking-tight">Items</h1>
      <Suspense
        fallback={
          <div className="h-5 w-64 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
        }
      >
        <ItemsContent />
      </Suspense>
    </section>
  );
}
