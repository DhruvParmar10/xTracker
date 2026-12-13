import { describe, expect, it } from "vitest";
import { getCategoryBreakdown, getSixMonthExpiryForecast } from "./forecast";
import type { CategoryOption, ItemListRecord } from "./queries";

function makeItem(overrides: Partial<ItemListRecord>): ItemListRecord {
  return {
    id: "item-1",
    title: "Passport",
    ownerMemberId: "member-1",
    ownerName: "Aarav",
    categoryId: "cat-1",
    categoryName: "Passport",
    idLast4: "1234",
    issueDate: "2020-01-01",
    expiryDate: "2027-01-10",
    offsetsOverride: null,
    status: "active",
    notes: null,
    watcherMemberIds: [],
    watcherNames: [],
    latestRenewal: null,
    renewalCount: 0,
    ...overrides,
  };
}

describe("getSixMonthExpiryForecast", () => {
  it("builds six sequential buckets across year boundary and skips archived items", () => {
    const today = "2026-11-15";
    const items = [
      makeItem({ id: "1", expiryDate: "2026-11-25", status: "active" }),
      makeItem({ id: "2", expiryDate: "2026-12-05", status: "active" }),
      makeItem({ id: "3", expiryDate: "2026-12-28", status: "active" }),
      makeItem({ id: "4", expiryDate: "2027-01-15", status: "active" }),
      makeItem({ id: "5", expiryDate: "2027-03-01", status: "archived" }),
      makeItem({ id: "6", expiryDate: "2027-08-01", status: "active" }),
    ];

    const buckets = getSixMonthExpiryForecast(items, today);

    expect(buckets).toHaveLength(6);
    expect(buckets.map((b) => `${b.monthKey}:${b.label}`)).toEqual([
      "2026-11:Nov",
      "2026-12:Dec",
      "2027-01:Jan",
      "2027-02:Feb",
      "2027-03:Mar",
      "2027-04:Apr",
    ]);
    expect(buckets[0]?.count).toBe(1);
    expect(buckets[0]?.urgentCount).toBe(1);
    expect(buckets[0]?.items).toHaveLength(1);
    expect(buckets[1]?.count).toBe(2);
    expect(buckets[1]?.urgentCount).toBe(1);
    expect(buckets[1]?.items.map((item) => item.expiryDate)).toEqual([
      "2026-12-05",
      "2026-12-28",
    ]);
    expect(buckets[2]?.count).toBe(1);
    expect(buckets[2]?.urgentCount).toBe(0);
    expect(buckets[4]?.count).toBe(0);
    expect(buckets[4]?.items).toEqual([]);
  });

  it("returns empty buckets when today is invalid", () => {
    expect(getSixMonthExpiryForecast([], "invalid")).toEqual([]);
  });
});

describe("getCategoryBreakdown", () => {
  it("counts active items, urgent counts, and next expiry per category sorted by volume", () => {
    const categories: CategoryOption[] = [
      { id: "cat-1", name: "Passport", defaultOffsets: [180, 90, 30, 7, 1] },
      {
        id: "cat-2",
        name: "Vehicle insurance",
        defaultOffsets: [30, 15, 7, 1],
      },
      { id: "cat-3", name: "Other", defaultOffsets: [30, 15, 7, 1] },
    ];
    const items: ItemListRecord[] = [
      makeItem({
        id: "a",
        categoryId: "cat-2",
        categoryName: "Vehicle insurance",
        expiryDate: "2026-11-20",
      }),
      makeItem({
        id: "b",
        categoryId: "cat-2",
        categoryName: "Vehicle insurance",
        expiryDate: "2027-05-01",
      }),
      makeItem({
        id: "c",
        categoryId: "cat-1",
        categoryName: "Passport",
        expiryDate: "2027-02-01",
      }),
      makeItem({
        id: "d",
        categoryId: "cat-1",
        categoryName: "Passport",
        expiryDate: "2026-11-18",
        status: "archived",
      }),
      makeItem({
        id: "e",
        categoryId: null,
        categoryName: null,
        expiryDate: "2027-06-01",
      }),
    ];

    const breakdown = getCategoryBreakdown(items, categories, "2026-11-15");

    expect(breakdown).toEqual([
      {
        categoryId: "cat-2",
        categoryName: "Vehicle insurance",
        totalCount: 2,
        urgentCount: 1,
        nextExpiryDate: "2026-11-20",
      },
      {
        categoryId: "cat-1",
        categoryName: "Passport",
        totalCount: 1,
        urgentCount: 0,
        nextExpiryDate: "2027-02-01",
      },
      {
        categoryId: "__uncategorized__",
        categoryName: "Uncategorized",
        totalCount: 1,
        urgentCount: 0,
        nextExpiryDate: "2027-06-01",
      },
      {
        categoryId: "cat-3",
        categoryName: "Other",
        totalCount: 0,
        urgentCount: 0,
        nextExpiryDate: null,
      },
    ]);
  });
});
