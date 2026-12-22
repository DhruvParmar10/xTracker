import { Suspense } from "react";
import { requireMember } from "@/lib/auth";
import { getTodayInTimeZone } from "@/lib/dates";
import { getItemsPageData } from "@/lib/items/queries";
import { ItemsClient } from "./items-client";

async function ItemsContent() {
  const member = await requireMember();
  const data = await getItemsPageData();
  const timeZone = process.env.APP_TIMEZONE || "Asia/Kolkata";
  const today = getTodayInTimeZone(timeZone);

  const showDevTools =
    process.env.NODE_ENV !== "production" && member.role === "admin";

  return (
    <ItemsClient
      items={data.items}
      members={data.members}
      categories={data.categories}
      currentMemberId={member.id}
      today={today}
      showDevTools={showDevTools}
    />
  );
}

export default function ItemsPage() {
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Items</h1>
      <Suspense
        fallback={
          <div className="h-48 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-800" />
        }
      >
        <ItemsContent />
      </Suspense>
    </section>
  );
}
