import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth";

async function CategoriesContent() {
  await requireAdmin();

  return (
    <p className="text-sm text-zinc-600 dark:text-zinc-400">
      Admin category and reminder offset configuration will be implemented in
      Phase 2.
    </p>
  );
}

export default function CategoriesPage() {
  return (
    <section className="space-y-2">
      <h1 className="text-2xl font-semibold tracking-tight">Categories</h1>
      <Suspense
        fallback={
          <div className="h-5 w-64 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
        }
      >
        <CategoriesContent />
      </Suspense>
    </section>
  );
}
