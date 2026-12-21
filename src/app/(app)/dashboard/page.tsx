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
      currentMemberId={member.id}
      currentMemberName={member.name}
      isAdmin={member.role === "admin"}
      today={today}
    />
  );
}

export default function DashboardPage() {
  return (
    <section>
      <Suspense
        fallback={
          <div className="space-y-6">
            <div className="h-9 w-72 animate-pulse rounded-full bg-slate-200/80" />
            <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_310px]">
              <div className="h-80 animate-pulse rounded-2xl bg-slate-200/80" />
              <div className="h-80 animate-pulse rounded-2xl bg-slate-200/80" />
            </div>
            <div className="h-12 animate-pulse rounded-2xl bg-slate-200/80" />
            <div className="h-20 animate-pulse rounded-2xl bg-slate-200/80" />
          </div>
        }
      >
        <DashboardContent />
      </Suspense>
    </section>
  );
}
