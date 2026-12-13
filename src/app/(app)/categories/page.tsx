import { asc, eq, sql } from "drizzle-orm";
import { Suspense } from "react";
import { categories, getDb, items } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { CategoriesClient } from "./categories-client";

async function CategoriesContent() {
  await requireAdmin();
  const db = getDb();

  const rows = await db
    .select({
      id: categories.id,
      name: categories.name,
      defaultOffsets: categories.defaultOffsets,
      itemCount: sql<number>`count(${items.id})::int`,
    })
    .from(categories)
    .leftJoin(items, eq(items.categoryId, categories.id))
    .groupBy(categories.id)
    .orderBy(asc(categories.name));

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
