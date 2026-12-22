import { asc, desc, eq, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import {
  categories,
  getDb,
  items,
  itemWatchers,
  members,
  renewals,
  type Member,
} from "@/db";
import { HOUSEHOLD_CACHE_TAGS } from "@/lib/cache-tags";
import type { PaymentFrequency } from "@/lib/validations/item";

export type ItemListRecord = {
  id: string;
  title: string;
  ownerMemberId: string;
  ownerName: string;
  categoryId: string | null;
  categoryName: string | null;
  categoryIcon?: string | null;
  idLast4: string | null;
  issueDate: string | null;
  lastPremiumDueDate?: string | null;
  expiryDate: string;
  amount: number | null;
  paymentFrequency: PaymentFrequency;
  offsetsOverride: number[] | null;
  notes: string | null;
  watcherMemberIds: string[];
  watcherNames: string[];
  latestRenewal: {
    oldExpiry: string;
    newExpiry: string;
    renewedAt: string;
  } | null;
  renewalCount: number;
};

export type MemberOption = {
  id: string;
  name: string;
  sortOrder?: number;
};

export type RenewalHistoryRecord = {
  id: string;
  itemId: string;
  itemTitle: string;
  oldExpiry: string;
  newExpiry: string;
  renewedAt: string;
};

export type CategoryOption = {
  id: string;
  name: string;
  icon?: string | null;
  defaultOffsets: number[];
};

export type CategorySummaryRecord = {
  id: string;
  name: string;
  icon: string | null;
  defaultOffsets: number[];
  itemCount: number;
};

export async function getItemsPageData(): Promise<{
  items: ItemListRecord[];
  members: MemberOption[];
  categories: CategoryOption[];
  recentRenewals: RenewalHistoryRecord[];
}> {
  "use cache";
  cacheLife("days");
  cacheTag(
    HOUSEHOLD_CACHE_TAGS.items,
    HOUSEHOLD_CACHE_TAGS.members,
    HOUSEHOLD_CACHE_TAGS.categories
  );

  const db = getDb();

  const [itemRows, memberRows, categoryRows, watcherRows, renewalRows] =
    await Promise.all([
      db.select().from(items).orderBy(asc(items.expiryDate), asc(items.title)),
      db
        .select({
          id: members.id,
          name: members.name,
          sortOrder: members.sortOrder,
        })
        .from(members)
        .orderBy(asc(members.sortOrder), asc(members.name)),
      db
        .select({
          id: categories.id,
          name: categories.name,
          icon: categories.icon,
          defaultOffsets: categories.defaultOffsets,
        })
        .from(categories)
        .orderBy(asc(categories.name)),
      db.select().from(itemWatchers),
      db
        .select({
          id: renewals.id,
          itemId: renewals.itemId,
          oldExpiry: renewals.oldExpiry,
          newExpiry: renewals.newExpiry,
          renewedAt: renewals.renewedAt,
        })
        .from(renewals)
        .orderBy(desc(renewals.renewedAt)),
    ]);

  const itemTitleById = new Map(itemRows.map((i) => [i.id, i.title]));

  const memberNameById = new Map(memberRows.map((m) => [m.id, m.name]));
  const categoryNameById = new Map(categoryRows.map((c) => [c.id, c.name]));
  const categoryIconById = new Map(categoryRows.map((c) => [c.id, c.icon]));

  const watchersByItem = new Map<string, string[]>();
  for (const w of watcherRows) {
    const list = watchersByItem.get(w.itemId) ?? [];
    list.push(w.memberId);
    watchersByItem.set(w.itemId, list);
  }

  const latestRenewalByItem = new Map<
    string,
    { oldExpiry: string; newExpiry: string; renewedAt: string }
  >();
  const renewalCountByItem = new Map<string, number>();
  for (const r of renewalRows) {
    renewalCountByItem.set(
      r.itemId,
      (renewalCountByItem.get(r.itemId) ?? 0) + 1
    );
    if (!latestRenewalByItem.has(r.itemId)) {
      latestRenewalByItem.set(r.itemId, {
        oldExpiry: r.oldExpiry,
        newExpiry: r.newExpiry,
        renewedAt: r.renewedAt,
      });
    }
  }

  const enrichedItems: ItemListRecord[] = itemRows.map((item) => {
    const watcherMemberIds = watchersByItem.get(item.id) ?? [];
    const watcherNames = watcherMemberIds
      .map((id) => memberNameById.get(id))
      .filter((name): name is string => Boolean(name));
    const parsedAmount =
      item.amount !== null && item.amount !== undefined
        ? Number(item.amount)
        : null;

    return {
      id: item.id,
      title: item.title,
      ownerMemberId: item.ownerMemberId,
      ownerName: memberNameById.get(item.ownerMemberId) ?? "Unknown",
      categoryId: item.categoryId,
      categoryName: item.categoryId
        ? (categoryNameById.get(item.categoryId) ?? null)
        : null,
      categoryIcon: item.categoryId
        ? (categoryIconById.get(item.categoryId) ?? null)
        : null,
      idLast4: item.idLast4,
      issueDate: item.issueDate,
      lastPremiumDueDate: item.lastPremiumDueDate,
      expiryDate: item.expiryDate,
      amount:
        parsedAmount !== null && Number.isFinite(parsedAmount)
          ? parsedAmount
          : null,
      paymentFrequency: item.paymentFrequency,
      offsetsOverride: item.offsetsOverride,
      notes: item.notes,
      watcherMemberIds,
      watcherNames,
      latestRenewal: latestRenewalByItem.get(item.id) ?? null,
      renewalCount: renewalCountByItem.get(item.id) ?? 0,
    };
  });

  const recentRenewals: RenewalHistoryRecord[] = renewalRows
    .slice(0, 10)
    .map((r) => ({
      id: r.id,
      itemId: r.itemId,
      itemTitle: itemTitleById.get(r.itemId) ?? "Item",
      oldExpiry: r.oldExpiry,
      newExpiry: r.newExpiry,
      renewedAt: r.renewedAt,
    }));

  return {
    items: enrichedItems,
    members: memberRows,
    categories: categoryRows,
    recentRenewals,
  };
}

export async function getMembersPageData(): Promise<Member[]> {
  "use cache";
  cacheLife("days");
  cacheTag(HOUSEHOLD_CACHE_TAGS.members);

  const db = getDb();
  return db
    .select()
    .from(members)
    .orderBy(asc(members.sortOrder), asc(members.name));
}

export async function getCategoriesPageData(): Promise<
  CategorySummaryRecord[]
> {
  "use cache";
  cacheLife("days");
  cacheTag(HOUSEHOLD_CACHE_TAGS.categories, HOUSEHOLD_CACHE_TAGS.items);

  const db = getDb();
  return db
    .select({
      id: categories.id,
      name: categories.name,
      icon: categories.icon,
      defaultOffsets: categories.defaultOffsets,
      itemCount: sql<number>`count(${items.id})::int`,
    })
    .from(categories)
    .leftJoin(items, eq(items.categoryId, categories.id))
    .groupBy(categories.id)
    .orderBy(asc(categories.name));
}
