import { asc } from "drizzle-orm";
import { Suspense } from "react";
import { getDb, members } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { MembersClient } from "./members-client";

async function MembersContent() {
  const currentAdmin = await requireAdmin();
  const db = getDb();
  const allMembers = await db.select().from(members).orderBy(asc(members.name));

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
