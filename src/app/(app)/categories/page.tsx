import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth";
import { getCategoriesPageData } from "@/lib/items/queries";
import { CategoriesClient } from "./categories-client";

async function CategoriesContent() {
  await requireAdmin();
  const rows = await getCategoriesPageData();

  return <CategoriesClient categories={rows} />;
}

export default function CategoriesPage() {
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Categories</h1>
      <Suspense
        fallback={
          <div className="h-48 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-800" />
        }
      >
        <CategoriesContent />
      </Suspense>
    </section>
  );
}
