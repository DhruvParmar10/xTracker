import { parseIsoDateParts } from "@/lib/dates";
import { getExpiryStatus } from "@/lib/items/expiry";
import type { CategoryOption, ItemListRecord } from "@/lib/items/queries";

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export type ForecastMonthBucket = {
  monthKey: string;
  label: string;
  year: number;
  count: number;
  urgentCount: number;
};

export type CategoryBreakdownEntry = {
  categoryId: string;
  categoryName: string;
  totalCount: number;
  urgentCount: number;
  nextExpiryDate: string | null;
};

export function getSixMonthExpiryForecast(
  items: ReadonlyArray<
    Pick<ItemListRecord, "expiryDate"> & { status?: "active" | "archived" }
  >,
  today: string
): ForecastMonthBucket[] {
  const parsedToday = parseIsoDateParts(today);
  if (!parsedToday) {
    return [];
  }

  const buckets: ForecastMonthBucket[] = [];
  const bucketIndex = new Map<string, ForecastMonthBucket>();

  for (let offset = 0; offset < 6; offset += 1) {
    const zeroBasedMonth = parsedToday.month - 1 + offset;
    const year = parsedToday.year + Math.floor(zeroBasedMonth / 12);
    const month = (zeroBasedMonth % 12) + 1;
    const monthKey = `${year}-${String(month).padStart(2, "0")}`;
    const bucket: ForecastMonthBucket = {
      monthKey,
      label: SHORT_MONTHS[month - 1],
      year,
      count: 0,
      urgentCount: 0,
    };
    buckets.push(bucket);
    bucketIndex.set(monthKey, bucket);
  }

  for (const item of items) {
    if (item.status === "archived") {
      continue;
    }
    const parsedExpiry = parseIsoDateParts(item.expiryDate);
    if (!parsedExpiry) {
      continue;
    }
    const monthKey = `${parsedExpiry.year}-${String(parsedExpiry.month).padStart(2, "0")}`;
    const bucket = bucketIndex.get(monthKey);
    if (!bucket) {
      continue;
    }
    bucket.count += 1;
    if (getExpiryStatus(item.expiryDate, today).band === "red") {
      bucket.urgentCount += 1;
    }
  }

  return buckets;
}

export function getCategoryBreakdown(
  items: ReadonlyArray<ItemListRecord>,
  categories: ReadonlyArray<CategoryOption>,
  today: string
): CategoryBreakdownEntry[] {
  const map = new Map<string, CategoryBreakdownEntry>();

  for (const category of categories) {
    map.set(category.id, {
      categoryId: category.id,
      categoryName: category.name,
      totalCount: 0,
      urgentCount: 0,
      nextExpiryDate: null,
    });
  }

  for (const item of items) {
    if (item.status === "archived") {
      continue;
    }
    const categoryKey = item.categoryId ?? "__uncategorized__";
    const categoryLabel = item.categoryName ?? "Uncategorized";
    let entry = map.get(categoryKey);
    if (!entry) {
      entry = {
        categoryId: categoryKey,
        categoryName: categoryLabel,
        totalCount: 0,
        urgentCount: 0,
        nextExpiryDate: null,
      };
      map.set(categoryKey, entry);
    }

    entry.totalCount += 1;
    if (getExpiryStatus(item.expiryDate, today).band === "red") {
      entry.urgentCount += 1;
    }
    if (!entry.nextExpiryDate || item.expiryDate < entry.nextExpiryDate) {
      entry.nextExpiryDate = item.expiryDate;
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.totalCount !== a.totalCount) {
      return b.totalCount - a.totalCount;
    }
    if (b.urgentCount !== a.urgentCount) {
      return b.urgentCount - a.urgentCount;
    }
    return a.categoryName.localeCompare(b.categoryName);
  });
}
