import { describe, expect, it } from "vitest";
import { computeDueReminders } from "@/lib/reminders/compute";

const memberA = { id: "member-a", hasAlertsEnabled: true };
const memberB = { id: "member-b", hasAlertsEnabled: true };
const memberMuted = { id: "member-muted", hasAlertsEnabled: false };

const catPassport = "cat-passport";

const baseInput = {
  today: "2026-06-01",
  categoryOffsets: {
    [catPassport]: [180, 90, 30, 7, 1],
  },
  watchers: [],
  members: [memberA, memberB, memberMuted],
  sentLog: [],
};

describe("computeDueReminders", () => {
  it("matches an exact offset hit", () => {
    const res = computeDueReminders({
      ...baseInput,
      items: [
        {
          id: "item-1",
          ownerMemberId: memberA.id,
          categoryId: catPassport,
          expiryDate: "2026-07-01", // 30 days after 2026-06-01
          offsetsOverride: null,
        },
      ],
    });

    expect(res).toEqual([
      {
        itemId: "item-1",
        memberId: memberA.id,
        expiryDate: "2026-07-01",
        dateKind: "expiry",
        daysLeft: 30,
        daysBefore: 30,
        kind: "upcoming",
      },
    ]);
  });

  it("returns empty when no offset or grace window matches", () => {
    const res = computeDueReminders({
      ...baseInput,
      items: [
        {
          id: "item-1",
          ownerMemberId: memberA.id,
          categoryId: catPassport,
          expiryDate: "2026-07-15", // 44 days left: not in {180,90,30,7,1,0} or -1/-2 window
          offsetsOverride: null,
        },
      ],
    });

    expect(res).toEqual([]);
  });

  it("uses offsets_override instead of category offsets", () => {
    const res = computeDueReminders({
      ...baseInput,
      items: [
        {
          id: "item-1",
          ownerMemberId: memberA.id,
          categoryId: catPassport,
          expiryDate: "2026-07-15", // 44 days left: matches override 45 (45-1=44), not category
          offsetsOverride: [45, 10],
        },
      ],
    });

    expect(res).toEqual([
      {
        itemId: "item-1",
        memberId: memberA.id,
        expiryDate: "2026-07-15",
        dateKind: "expiry",
        daysLeft: 44,
        daysBefore: 45,
        kind: "upcoming",
      },
    ]);
  });

  it("always reminds on the expiry day (daysBefore = 0)", () => {
    const res = computeDueReminders({
      ...baseInput,
      items: [
        {
          id: "item-1",
          ownerMemberId: memberA.id,
          categoryId: null,
          expiryDate: "2026-06-01",
          offsetsOverride: [30],
        },
      ],
    });

    expect(res).toEqual([
      {
        itemId: "item-1",
        memberId: memberA.id,
        expiryDate: "2026-06-01",
        dateKind: "expiry",
        daysLeft: 0,
        daysBefore: 0,
        kind: "upcoming",
      },
    ]);
  });

  it("sends weekly overdue reminders at -7 and -14, but not -3", () => {
    const res = computeDueReminders({
      ...baseInput,
      items: [
        {
          id: "item-minus-7",
          ownerMemberId: memberA.id,
          categoryId: catPassport,
          expiryDate: "2026-05-25", // -7
          offsetsOverride: null,
        },
        {
          id: "item-minus-14",
          ownerMemberId: memberA.id,
          categoryId: catPassport,
          expiryDate: "2026-05-18", // -14
          offsetsOverride: null,
        },
        {
          id: "item-minus-3",
          ownerMemberId: memberA.id,
          categoryId: catPassport,
          expiryDate: "2026-05-29", // -3
          offsetsOverride: null,
        },
      ],
    });

    expect(res).toEqual([
      {
        itemId: "item-minus-7",
        memberId: memberA.id,
        expiryDate: "2026-05-25",
        dateKind: "expiry",
        daysLeft: -7,
        daysBefore: -7,
        kind: "expired",
      },
      {
        itemId: "item-minus-14",
        memberId: memberA.id,
        expiryDate: "2026-05-18",
        dateKind: "expiry",
        daysLeft: -14,
        daysBefore: -14,
        kind: "expired",
      },
    ]);
  });

  it("supports the two-day grace window and picks the smallest matching offset", () => {
    const res = computeDueReminders({
      ...baseInput,
      items: [
        {
          id: "item-grace-2",
          ownerMemberId: memberA.id,
          categoryId: catPassport,
          expiryDate: "2026-06-06", // 5 days left -> matches offset 7 (7 - 2)
          offsetsOverride: null,
        },
        {
          id: "item-overlap",
          ownerMemberId: memberA.id,
          categoryId: null,
          expiryDate: "2026-06-02", // 1 day left -> matches both 3 (3 - 2) and 1 (exact); smallest is 1
          offsetsOverride: [3, 1],
        },
      ],
    });

    expect(res).toEqual([
      {
        itemId: "item-grace-2",
        memberId: memberA.id,
        expiryDate: "2026-06-06",
        dateKind: "expiry",
        daysLeft: 5,
        daysBefore: 7,
        kind: "upcoming",
      },
      {
        itemId: "item-overlap",
        memberId: memberA.id,
        expiryDate: "2026-06-02",
        dateKind: "expiry",
        daysLeft: 1,
        daysBefore: 1,
        kind: "upcoming",
      },
    ]);
  });

  it("sends at most one reminder per item per member per run even if owner is also a watcher", () => {
    const res = computeDueReminders({
      ...baseInput,
      items: [
        {
          id: "item-1",
          ownerMemberId: memberA.id,
          categoryId: catPassport,
          expiryDate: "2026-06-08", // 7 days left
          offsetsOverride: null,
        },
      ],
      watchers: [
        { itemId: "item-1", memberId: memberA.id },
        { itemId: "item-1", memberId: memberB.id },
        { itemId: "item-1", memberId: memberB.id },
      ],
    });

    expect(res).toHaveLength(2);
    expect(res.map((r) => r.memberId)).toEqual([memberA.id, memberB.id]);
  });

  it("skips candidates already in sentLog, while failed attempts not in sentLog do not block", () => {
    // Only status='sent' entries belong in sentLog; a prior failed attempt leaves the candidate out of sentLog.
    const res = computeDueReminders({
      ...baseInput,
      items: [
        {
          id: "item-1",
          ownerMemberId: memberA.id,
          categoryId: catPassport,
          expiryDate: "2026-06-08", // 7 days left -> daysBefore 7
          offsetsOverride: null,
        },
      ],
      watchers: [{ itemId: "item-1", memberId: memberB.id }],
      sentLog: [
        {
          itemId: "item-1",
          memberId: memberA.id,
          expiryDate: "2026-06-08",
          daysBefore: 7,
        },
      ],
    });

    // memberA was sent -> skipped; memberB failed earlier (absent from sentLog) -> retried
    expect(res).toEqual([
      {
        itemId: "item-1",
        memberId: memberB.id,
        expiryDate: "2026-06-08",
        dateKind: "expiry",
        daysLeft: 7,
        daysBefore: 7,
        kind: "upcoming",
      },
    ]);
  });

  it("excludes members with hasAlertsEnabled = false", () => {
    const res = computeDueReminders({
      ...baseInput,
      items: [
        {
          id: "active-item",
          ownerMemberId: memberMuted.id,
          categoryId: catPassport,
          expiryDate: "2026-06-08",
          offsetsOverride: null,
        },
      ],
      watchers: [{ itemId: "active-item", memberId: memberA.id }],
    });

    expect(res).toEqual([
      {
        itemId: "active-item",
        memberId: memberA.id,
        expiryDate: "2026-06-08",
        dateKind: "expiry",
        daysLeft: 7,
        daysBefore: 7,
        kind: "upcoming",
      },
    ]);
  });

  it("handles month, year, and leap-day boundaries accurately", () => {
    const leapYearRes = computeDueReminders({
      ...baseInput,
      today: "2024-02-28",
      items: [
        {
          id: "leap-item",
          ownerMemberId: memberA.id,
          categoryId: null,
          expiryDate: "2024-03-01", // 2024 has Feb 29 -> 2 days left -> matches offset 1? No, offset 2? With default {60,30,15,7,1}, let's use override [2] vs [1]
          offsetsOverride: [2],
        },
      ],
    });
    expect(leapYearRes[0]?.daysLeft).toBe(2);

    const nonLeapYearRes = computeDueReminders({
      ...baseInput,
      today: "2025-02-28",
      items: [
        {
          id: "non-leap-item",
          ownerMemberId: memberA.id,
          categoryId: null,
          expiryDate: "2025-03-01", // 1 day left
          offsetsOverride: [1],
        },
      ],
    });
    expect(nonLeapYearRes[0]?.daysLeft).toBe(1);

    const yearBoundaryRes = computeDueReminders({
      ...baseInput,
      today: "2026-12-25",
      items: [
        {
          id: "new-year-item",
          ownerMemberId: memberA.id,
          categoryId: null,
          expiryDate: "2027-01-01", // 7 days left across year boundary
          offsetsOverride: [7],
        },
      ],
    });
    expect(yearBoundaryRes[0]?.daysLeft).toBe(7);
  });

  it("reminds again after an item is renewed with a new expiry_date", () => {
    const res = computeDueReminders({
      ...baseInput,
      today: "2027-05-25",
      items: [
        {
          id: "item-1",
          ownerMemberId: memberA.id,
          categoryId: catPassport,
          expiryDate: "2027-06-01", // renewed to next year
          offsetsOverride: null,
        },
      ],
      sentLog: [
        {
          itemId: "item-1",
          memberId: memberA.id,
          expiryDate: "2026-06-01", // previous cycle's expiry
          daysBefore: 7,
        },
      ],
    });

    expect(res).toEqual([
      {
        itemId: "item-1",
        memberId: memberA.id,
        expiryDate: "2027-06-01",
        dateKind: "expiry",
        daysLeft: 7,
        daysBefore: 7,
        kind: "upcoming",
      },
    ]);
  });

  it("reminds on both lastPremiumDueDate and maturity date (expiryDate) separately without duplicating when equal", () => {
    const dual = computeDueReminders({
      ...baseInput,
      today: "2035-01-03",
      items: [
        {
          id: "lic-1",
          ownerMemberId: memberA.id,
          categoryId: null,
          lastPremiumDueDate: "2035-01-10", // 7 days left
          expiryDate: "2035-02-02", // 30 days left
          offsetsOverride: [30, 7],
        },
      ],
    });
    expect(dual).toEqual([
      {
        itemId: "lic-1",
        memberId: memberA.id,
        expiryDate: "2035-01-10",
        dateKind: "last_premium",
        daysLeft: 7,
        daysBefore: 7,
        kind: "upcoming",
      },
      {
        itemId: "lic-1",
        memberId: memberA.id,
        expiryDate: "2035-02-02",
        dateKind: "maturity",
        daysLeft: 30,
        daysBefore: 30,
        kind: "upcoming",
      },
    ]);

    // When lastPremiumDueDate equals maturity date, only one reminder fires
    const same = computeDueReminders({
      ...baseInput,
      today: "2035-01-03",
      items: [
        {
          id: "lic-2",
          ownerMemberId: memberA.id,
          categoryId: null,
          lastPremiumDueDate: "2035-01-10",
          expiryDate: "2035-01-10",
          offsetsOverride: [7],
        },
      ],
    });
    expect(same).toEqual([
      {
        itemId: "lic-2",
        memberId: memberA.id,
        expiryDate: "2035-01-10",
        dateKind: "maturity",
        daysLeft: 7,
        daysBefore: 7,
        kind: "upcoming",
      },
    ]);

    // Dedupe for lastPremiumDueDate does not suppress maturity reminder
    const afterLastSent = computeDueReminders({
      ...baseInput,
      today: "2035-01-03",
      items: [
        {
          id: "lic-1",
          ownerMemberId: memberA.id,
          categoryId: null,
          lastPremiumDueDate: "2035-01-10",
          expiryDate: "2035-02-02",
          offsetsOverride: [30, 7],
        },
      ],
      sentLog: [
        {
          itemId: "lic-1",
          memberId: memberA.id,
          expiryDate: "2035-01-10",
          daysBefore: 7,
        },
      ],
    });
    expect(afterLastSent).toHaveLength(1);
    expect(afterLastSent[0]?.dateKind).toBe("maturity");
  });
});
