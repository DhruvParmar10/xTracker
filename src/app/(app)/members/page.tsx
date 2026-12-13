import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth";
import { getMembersPageData } from "@/lib/items/queries";
import { MembersClient } from "./members-client";

async function MembersContent() {
  const [currentAdmin, allMembers] = await Promise.all([
    requireAdmin(),
    getMembersPageData(),
  ]);

  return (
    <MembersClient members={allMembers} currentMemberId={currentAdmin.id} />
  );
}

export default function MembersPage() {
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Members</h1>
      <Suspense
        fallback={
          <div className="h-48 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-800" />
        }
      >
        <MembersContent />
      </Suspense>
    </section>
  );
}
