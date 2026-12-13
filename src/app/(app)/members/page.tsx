import { requireAdmin } from "@/lib/auth";

export default async function MembersPage() {
  await requireAdmin();

  return (
    <section className="space-y-2">
      <h1 className="text-2xl font-semibold tracking-tight">Members</h1>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Admin member invitations and alert settings will be implemented in Phase
        2.
      </p>
    </section>
  );
}
