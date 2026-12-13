import { Suspense } from "react";
import { requireMember } from "@/lib/auth";
import { getTodayInTimeZone } from "@/lib/dates";
import { getItemsPageData } from "@/lib/items/queries";
import { DashboardClient } from "./dashboard-client";

async function DashboardContent() {
  const member = await requireMember();
  const data = await getItemsPageData();
  const timeZone = process.env.APP_TIMEZONE || "Asia/Kolkata";
  const today = getTodayInTimeZone(timeZone);

  return (
    <DashboardClient
      items={data.items}
      members={data.members}
      categories={data.categories}
      recentRenewals={data.recentRenewals}
      currentMemberId={member.id}
      currentMemberName={member.name}
      isAdmin={member.role === "admin"}
      today={today}
    />
  );
}

export default function DashboardPage() {
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
      <Suspense
        fallback={
          <div className="h-48 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-800" />
        }
      >
        <DashboardContent />
      </Suspense>
    </section>
  );
}
