import { requireAdmin } from "@/lib/auth";

export default async function CategoriesPage() {
  await requireAdmin();

  return (
    <section className="space-y-2">
      <h1 className="text-2xl font-semibold tracking-tight">Categories</h1>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Admin category and reminder offset configuration will be implemented in
        Phase 2.
      </p>
    </section>
  );
}
