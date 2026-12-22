import { parseIsoDateParts } from "@/lib/dates";
import { getExpiryStatus, type ExpiryBand } from "@/lib/items/expiry";
import type { ItemListRecord, MemberOption } from "@/lib/items/queries";
import type { PaymentFrequency } from "@/lib/validations/item";

export const FY_MONTH_ORDER = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3] as const;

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

const FULL_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const FREQUENCY_SHORT_LABELS: Record<PaymentFrequency, string> = {
  one_time: "Once",
  yearly: "Yr",
  half_yearly: "6M",
  quarterly: "Qtr",
  monthly: "Mo",
};

export type FyMonthSlot = {
  index: number;
  year: number;
  month: number;
  monthKey: string;
  shortLabel: string;
  label: string;
};

export type FyOccurrenceKind =
  "expiry" | "premium" | "last_premium" | "maturity";

export type FyCellEntry = {
  itemId: string;
  title: string;
  categoryName: string | null;
  categoryIcon?: string | null;
  expiryDate: string;
  maturityDate?: string | null;
  amount: number | null;
  paymentFrequency: PaymentFrequency;
  isAnchorExpiry: boolean;
  eventKind?: FyOccurrenceKind;
  band: ExpiryBand;
};

export type FyMonthSummary = {
  amount: number;
  count: number;
  urgentCount: number;
  amberCount: number;
  entries: FyCellEntry[];
};

export type FyItemRow = {
  item: ItemListRecord;
  monthCells: Record<string, FyCellEntry | null>;
  rowTotalAmount: number;
  occurrenceCount: number;
};

export type FyPersonRow = {
  sr: number;
  memberId: string;
  memberName: string;
  itemCount: number;
  eventCount: number;
  monthTotals: Record<string, FyMonthSummary>;
  rowTotalAmount: number;
  urgentCount: number;
  itemRows: FyItemRow[];
};

export type FinancialYearMatrix = {
  fyStartYear: number;
  fyLabel: string;
  fyShortRange: string;
  months: FyMonthSlot[];
  people: FyPersonRow[];
  monthColumnTotals: Record<
    string,
    { amount: number; count: number; urgentCount: number }
  >;
  grandTotalAmount: number;
  totalDueEvents: number;
  totalItemsInFy: number;
  urgentItemsInFy: number;
  currentMonthKey: string;
};

/** Return the starting calendar year of the Indian Financial Year (Apr–Mar) containing `isoDate`. */
export function getCurrentFinancialYearStart(isoDate: string): number {
  const parts = parseIsoDateParts(isoDate);
  if (!parts) {
    return new Date().getUTCFullYear();
  }
  return parts.month >= 4 ? parts.year : parts.year - 1;
}

/** Format an Indian FY label such as `FY 2026–27`. */
export function formatFinancialYearLabel(fyStartYear: number): string {
  const endShort = String((fyStartYear + 1) % 100).padStart(2, "0");
  return `FY ${fyStartYear}–${endShort}`;
}

/** Build the 12 ordered month slots from April `fyStartYear` through March `fyStartYear + 1`. */
export function getFyMonthSlots(fyStartYear: number): FyMonthSlot[] {
  return FY_MONTH_ORDER.map((month, index) => {
    const year = month >= 4 ? fyStartYear : fyStartYear + 1;
    const monthKey = `${year}-${String(month).padStart(2, "0")}`;
    return {
      index,
      year,
      month,
      monthKey,
      shortLabel: SHORT_MONTHS[month - 1],
      label: FULL_MONTHS[month - 1],
    };
  });
}

/** Return true when a category name represents LIC (word-boundary safe so "licence" does not match). */
export function isLicCategoryName(
  categoryName: string | null | undefined
): boolean {
  if (!categoryName) {
    return false;
  }
  return /\blic\b/i.test(categoryName.trim());
}

/**
 * Strip a redundant leading owner prefix (e.g. `Dhruv · `, `Dhruv Parmar · `, or `Dhruv's `)
 * from an item title when it is already nested under that owner's row.
 */
export function stripOwnerPrefix(title: string, ownerName: string): string {
  const trimmedTitle = title.trim();
  const trimmedOwner = ownerName.trim();
  if (!trimmedOwner) {
    return trimmedTitle;
  }

  const escapedOwner = trimmedOwner.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const stripped = trimmedTitle
    .replace(
      new RegExp(
        `^${escapedOwner}(?:\\s+[A-Za-z][A-Za-z.'-]*){0,2}\\s*(?:[·\\-—:]|'s|’s)\\s*`,
        "i"
      ),
      ""
    )
    .trim();

  return stripped || trimmedTitle;
}

/** Return a short 1-word label for compact matrix cells so items are readable without hovering. */
export function getCompactCategoryLabel(
  categoryName: string | null | undefined,
  fallbackTitle?: string
): string {
  const title = fallbackTitle?.trim() ?? "";
  if (/\bdebit\b/i.test(title)) return "Debit";
  if (/\bcredit\b/i.test(title)) return "Credit";

  const name = categoryName?.trim() ?? "";
  if (/driving|licen[cs]e/i.test(name)) return "DL";
  if (/\bpuc\b|pollution|emission/i.test(name)) return "PUC";
  if (/\blic\b/i.test(name)) return "LIC";
  if (/debit/i.test(name)) return "Debit";
  if (/credit/i.test(name)) return "Credit";
  if (/health|medical/i.test(name)) return "Health";
  if (/vehicle|car|auto/i.test(name)) return "Vehicle";
  if (/passport/i.test(name)) return "Pass";

  const source = name || title;
  if (!source) return "Due";
  const firstWord = source.split(/[\s·\-—]+/).find(Boolean) ?? "Due";
  return firstWord.length <= 7 ? firstWord : `${firstWord.slice(0, 6)}.`;
}

/** Return short compact label for a payment frequency badge. */
export function getFrequencyShortLabel(frequency: PaymentFrequency): string {
  return FREQUENCY_SHORT_LABELS[frequency];
}

/** Format a number using Indian digit grouping (e.g. `6,35,985`), prefixed with `₹`. */
export function formatInr(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  const hasDecimals = Math.abs(rounded - Math.trunc(rounded)) > 0.001;
  const formatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(rounded);
  return `₹${formatted}`;
}

/** Format a number using Indian digit grouping without currency symbol (for tight cells). */
export function formatInrNumber(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  const hasDecimals = Math.abs(rounded - Math.trunc(rounded)) > 0.001;
  return new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(rounded);
}

function monthMatchesFrequency(
  slotMonth: number,
  anchorMonth: number,
  frequency: PaymentFrequency
): boolean {
  const diff = (((slotMonth - anchorMonth) % 12) + 12) % 12;
  switch (frequency) {
    case "monthly":
      return true;
    case "quarterly":
      return diff % 3 === 0;
    case "half_yearly":
      return diff % 6 === 0;
    case "yearly":
      return diff === 0;
    case "one_time":
      return false;
  }
}

/** Compute the matching month slots inside `fyStartYear` for a single item. */
export function getItemOccurrencesInFy(
  item: Pick<
    ItemListRecord,
    "expiryDate" | "lastPremiumDueDate" | "issueDate" | "paymentFrequency"
  >,
  months: ReadonlyArray<FyMonthSlot>
): Array<{
  monthKey: string;
  isAnchorExpiry: boolean;
  kind?: FyOccurrenceKind;
  targetDate?: string;
  maturityDateInSameMonth?: string | null;
}> {
  const expiryParts = parseIsoDateParts(item.expiryDate);
  if (!expiryParts) {
    return [];
  }

  const expiryMonthKey = `${expiryParts.year}-${String(expiryParts.month).padStart(2, "0")}`;
  const issueParts = item.issueDate ? parseIsoDateParts(item.issueDate) : null;
  const issueMonthKey = issueParts
    ? `${issueParts.year}-${String(issueParts.month).padStart(2, "0")}`
    : null;

  const hasSeparateLastPremium =
    Boolean(item.lastPremiumDueDate) &&
    item.lastPremiumDueDate !== item.expiryDate;
  const lastPremiumParts =
    hasSeparateLastPremium && item.lastPremiumDueDate
      ? parseIsoDateParts(item.lastPremiumDueDate)
      : null;

  if (hasSeparateLastPremium && lastPremiumParts && item.lastPremiumDueDate) {
    const lastPremiumMonthKey = `${lastPremiumParts.year}-${String(lastPremiumParts.month).padStart(2, "0")}`;
    const byMonthKey = new Map<
      string,
      {
        monthKey: string;
        isAnchorExpiry: boolean;
        kind: FyOccurrenceKind;
        targetDate: string;
        maturityDateInSameMonth?: string | null;
      }
    >();

    if (item.paymentFrequency === "one_time") {
      const slot = months.find((m) => m.monthKey === lastPremiumMonthKey);
      if (slot) {
        byMonthKey.set(slot.monthKey, {
          monthKey: slot.monthKey,
          isAnchorExpiry: true,
          kind: "last_premium",
          targetDate: item.lastPremiumDueDate,
        });
      }
    } else {
      for (const slot of months) {
        if (issueMonthKey && slot.monthKey < issueMonthKey) {
          continue;
        }
        if (slot.monthKey > lastPremiumMonthKey) {
          continue;
        }
        if (
          monthMatchesFrequency(
            slot.month,
            lastPremiumParts.month,
            item.paymentFrequency
          )
        ) {
          const isLast = slot.monthKey === lastPremiumMonthKey;
          byMonthKey.set(slot.monthKey, {
            monthKey: slot.monthKey,
            isAnchorExpiry: isLast,
            kind: isLast ? "last_premium" : "premium",
            targetDate: item.lastPremiumDueDate,
          });
        }
      }
    }

    const maturitySlot = months.find((m) => m.monthKey === expiryMonthKey);
    if (maturitySlot) {
      const existing = byMonthKey.get(maturitySlot.monthKey);
      if (existing) {
        existing.maturityDateInSameMonth = item.expiryDate;
      } else {
        byMonthKey.set(maturitySlot.monthKey, {
          monthKey: maturitySlot.monthKey,
          isAnchorExpiry: true,
          kind: "maturity",
          targetDate: item.expiryDate,
        });
      }
    }

    return months
      .map((slot) => byMonthKey.get(slot.monthKey))
      .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
  }

  if (item.paymentFrequency === "one_time") {
    const slot = months.find((m) => m.monthKey === expiryMonthKey);
    return slot ? [{ monthKey: slot.monthKey, isAnchorExpiry: true }] : [];
  }

  const matches: Array<{ monthKey: string; isAnchorExpiry: boolean }> = [];
  for (const slot of months) {
    if (issueMonthKey && slot.monthKey < issueMonthKey) {
      continue;
    }
    if (slot.monthKey > expiryMonthKey) {
      continue;
    }
    if (
      monthMatchesFrequency(
        slot.month,
        expiryParts.month,
        item.paymentFrequency
      )
    ) {
      matches.push({
        monthKey: slot.monthKey,
        isAnchorExpiry: slot.monthKey === expiryMonthKey,
      });
    }
  }
  return matches;
}

/** Build the complete per-person April–March Financial Year matrix. */
export function buildFinancialYearMatrix(input: {
  items: ReadonlyArray<ItemListRecord>;
  members: ReadonlyArray<MemberOption>;
  fyStartYear: number;
  today: string;
}): FinancialYearMatrix {
  const { items, members, fyStartYear, today } = input;
  const months = getFyMonthSlots(fyStartYear);
  const todayParts = parseIsoDateParts(today);
  const currentMonthKey = todayParts
    ? `${todayParts.year}-${String(todayParts.month).padStart(2, "0")}`
    : "";

  const monthColumnTotals: FinancialYearMatrix["monthColumnTotals"] = {};
  for (const slot of months) {
    monthColumnTotals[slot.monthKey] = { amount: 0, count: 0, urgentCount: 0 };
  }

  const itemsByMember = new Map<string, ItemListRecord[]>();
  const knownMemberNames = new Map<string, string>();
  const memberSortOrderById = new Map<string, number>();
  let hasExplicitSortOrder = false;

  for (const m of members) {
    knownMemberNames.set(m.id, m.name);
    itemsByMember.set(m.id, []);
    if (typeof m.sortOrder === "number") {
      hasExplicitSortOrder = true;
      memberSortOrderById.set(m.id, m.sortOrder);
    }
  }
  for (const item of items) {
    if (!knownMemberNames.has(item.ownerMemberId)) {
      knownMemberNames.set(item.ownerMemberId, item.ownerName);
      itemsByMember.set(item.ownerMemberId, []);
    }
    itemsByMember.get(item.ownerMemberId)!.push(item);
  }

  let grandTotalAmount = 0;
  let totalDueEvents = 0;
  let totalItemsInFy = 0;
  let urgentItemsInFy = 0;

  const people: FyPersonRow[] = [];

  const sortedMemberIds = Array.from(knownMemberNames.keys()).sort((a, b) =>
    (knownMemberNames.get(a) ?? "").localeCompare(knownMemberNames.get(b) ?? "")
  );

  for (const memberId of sortedMemberIds) {
    const memberName = knownMemberNames.get(memberId) ?? "Unknown";
    const memberItems = itemsByMember.get(memberId) ?? [];

    const monthTotals: Record<string, FyMonthSummary> = {};
    for (const slot of months) {
      monthTotals[slot.monthKey] = {
        amount: 0,
        count: 0,
        urgentCount: 0,
        amberCount: 0,
        entries: [],
      };
    }

    const itemRows: FyItemRow[] = [];
    let rowTotalAmount = 0;
    let eventCount = 0;
    let memberUrgentCount = 0;

    for (const item of memberItems) {
      const occurrences = getItemOccurrencesInFy(item, months);
      if (occurrences.length === 0) {
        continue;
      }

      const monthCells: Record<string, FyCellEntry | null> = {};
      for (const slot of months) {
        monthCells[slot.monthKey] = null;
      }

      let itemRowTotal = 0;
      let hasUrgentInRow = false;

      for (const occ of occurrences) {
        const eventKind: FyOccurrenceKind =
          occ.kind ?? (occ.isAnchorExpiry ? "expiry" : "premium");
        const targetDate = occ.targetDate ?? item.expiryDate;
        const targetStatus = getExpiryStatus(targetDate, today);
        const entryBand: ExpiryBand = occ.isAnchorExpiry
          ? targetStatus.band
          : targetStatus.band === "red" && targetDate < today
            ? "red"
            : "green";
        const cellAmount = eventKind === "maturity" ? null : item.amount;

        const cellEntry: FyCellEntry = {
          itemId: item.id,
          title: item.title,
          categoryName: item.categoryName,
          categoryIcon: item.categoryIcon,
          expiryDate: targetDate,
          maturityDate:
            eventKind === "maturity"
              ? item.expiryDate
              : (occ.maturityDateInSameMonth ?? null),
          amount: cellAmount,
          paymentFrequency: item.paymentFrequency,
          isAnchorExpiry: occ.isAnchorExpiry,
          eventKind,
          band: entryBand,
        };

        monthCells[occ.monthKey] = cellEntry;

        const bucket = monthTotals[occ.monthKey];
        const colBucket = monthColumnTotals[occ.monthKey];
        if (bucket && colBucket) {
          bucket.count += 1;
          bucket.entries.push(cellEntry);
          colBucket.count += 1;

          if (entryBand === "red") {
            bucket.urgentCount += 1;
            colBucket.urgentCount += 1;
            hasUrgentInRow = true;
          } else if (entryBand === "amber") {
            bucket.amberCount += 1;
          }

          if (cellAmount !== null && cellAmount > 0) {
            bucket.amount =
              Math.round((bucket.amount + cellAmount) * 100) / 100;
            colBucket.amount =
              Math.round((colBucket.amount + cellAmount) * 100) / 100;
            itemRowTotal = Math.round((itemRowTotal + cellAmount) * 100) / 100;
          }
        }
      }

      itemRows.push({
        item,
        monthCells,
        rowTotalAmount: itemRowTotal,
        occurrenceCount: occurrences.length,
      });

      rowTotalAmount = Math.round((rowTotalAmount + itemRowTotal) * 100) / 100;
      eventCount += occurrences.length;
      totalDueEvents += occurrences.length;
      totalItemsInFy += 1;
      if (hasUrgentInRow) {
        memberUrgentCount += 1;
        urgentItemsInFy += 1;
      }
    }

    grandTotalAmount =
      Math.round((grandTotalAmount + rowTotalAmount) * 100) / 100;

    // Sort item rows: items with amounts first (highest total first), then soonest expiry
    itemRows.sort((a, b) => {
      if (a.rowTotalAmount !== b.rowTotalAmount) {
        return b.rowTotalAmount - a.rowTotalAmount;
      }
      return a.item.expiryDate.localeCompare(b.item.expiryDate);
    });

    people.push({
      sr: people.length + 1,
      memberId,
      memberName,
      itemCount: itemRows.length,
      eventCount,
      monthTotals,
      rowTotalAmount,
      urgentCount: memberUrgentCount,
      itemRows,
    });
  }

  // When members carry explicit sortOrder values (from dashboard drag-and-drop),
  // preserve that exact order regardless of whether a member has items in this FY.
  // Otherwise fall back to active-first alphabetical ordering.
  if (hasExplicitSortOrder) {
    people.sort((a, b) => {
      const aOrder =
        memberSortOrderById.get(a.memberId) ?? Number.MAX_SAFE_INTEGER;
      const bOrder =
        memberSortOrderById.get(b.memberId) ?? Number.MAX_SAFE_INTEGER;
      if (aOrder !== bOrder) {
        return aOrder - bOrder;
      }
      return a.memberName.localeCompare(b.memberName);
    });
  } else {
    people.sort((a, b) => {
      const aHas = a.itemCount > 0 ? 0 : 1;
      const bHas = b.itemCount > 0 ? 0 : 1;
      if (aHas !== bHas) {
        return aHas - bHas;
      }
      return a.memberName.localeCompare(b.memberName);
    });
  }
  people.forEach((person, idx) => {
    person.sr = idx + 1;
  });

  return {
    fyStartYear,
    fyLabel: formatFinancialYearLabel(fyStartYear),
    fyShortRange: `Apr ${fyStartYear} – Mar ${fyStartYear + 1}`,
    months,
    people,
    monthColumnTotals,
    grandTotalAmount,
    totalDueEvents,
    totalItemsInFy,
    urgentItemsInFy,
    currentMonthKey,
  };
}
