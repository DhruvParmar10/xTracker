import { diffDays } from "@/lib/dates";

export const DEFAULT_REMINDER_OFFSETS = [60, 30, 15, 7, 1] as const;

export type ReminderDateKind = "expiry" | "last_premium" | "maturity";

export type ReminderItemInput = {
  id: string;
  ownerMemberId: string;
  categoryId: string | null;
  lastPremiumDueDate?: string | null; // YYYY-MM-DD (optional, e.g. LIC)
  expiryDate: string; // YYYY-MM-DD (maturity date for LIC)
  offsetsOverride: number[] | null;
};

export type ReminderWatcherInput = {
  itemId: string;
  memberId: string;
};

export type ReminderMemberInput = {
  id: string;
  hasAlertsEnabled: boolean;
};

export type SentLogInput = {
  itemId: string;
  memberId: string;
  expiryDate: string;
  daysBefore: number;
};

export type DueReminder = {
  itemId: string;
  memberId: string;
  expiryDate: string;
  dateKind?: ReminderDateKind;
  daysLeft: number;
  daysBefore: number;
  kind: "upcoming" | "expired";
};

function resolveItemOffsets(
  item: ReminderItemInput,
  categoryOffsets: Record<string, number[]>
): number[] {
  const baseOffsets =
    item.offsetsOverride && item.offsetsOverride.length > 0
      ? item.offsetsOverride
      : item.categoryId &&
          categoryOffsets[item.categoryId] &&
          categoryOffsets[item.categoryId].length > 0
        ? categoryOffsets[item.categoryId]
        : DEFAULT_REMINDER_OFFSETS;

  // Always include 0 (expiry day) and sort ascending so the smallest matching offset wins.
  return Array.from(new Set([...baseOffsets, 0])).sort((a, b) => a - b);
}

function matchReminderSchedule(
  daysLeft: number,
  offsetsAscending: number[]
): { daysBefore: number; kind: "upcoming" | "expired" } | null {
  if (daysLeft < 0) {
    if (daysLeft % 7 === 0) {
      return { daysBefore: daysLeft, kind: "expired" };
    }
    return null;
  }

  // Upcoming: match smallest offset `o` where `daysLeft` is `o`, `o - 1`, or `o - 2`.
  for (const offset of offsetsAscending) {
    if (
      daysLeft === offset ||
      daysLeft === offset - 1 ||
      daysLeft === offset - 2
    ) {
      return { daysBefore: offset, kind: "upcoming" };
    }
  }

  return null;
}

function makeSentKey(entry: {
  itemId: string;
  memberId: string;
  expiryDate: string;
  daysBefore: number;
}): string {
  return `${entry.itemId}:${entry.memberId}:${entry.expiryDate}:${entry.daysBefore}`;
}

/**
 * Pure reminder scheduling function with no I/O.
 * Evaluates active items against `today` (`YYYY-MM-DD`) and returns deduplicated
 * due reminders for alert-enabled owners and watchers.
 */
export function computeDueReminders(input: {
  today: string;
  items: ReminderItemInput[];
  categoryOffsets: Record<string, number[]>;
  watchers: ReminderWatcherInput[];
  members: ReminderMemberInput[];
  sentLog: SentLogInput[];
}): DueReminder[] {
  const alertsEnabledByMember = new Map<string, boolean>();
  for (const member of input.members) {
    alertsEnabledByMember.set(member.id, member.hasAlertsEnabled);
  }

  const watchersByItem = new Map<string, string[]>();
  for (const watcher of input.watchers) {
    const list = watchersByItem.get(watcher.itemId) ?? [];
    list.push(watcher.memberId);
    watchersByItem.set(watcher.itemId, list);
  }

  const sentKeys = new Set<string>(input.sentLog.map(makeSentKey));
  const due: DueReminder[] = [];

  for (const item of input.items) {
    const offsets = resolveItemOffsets(item, input.categoryOffsets);
    const targets: Array<{ date: string; dateKind: ReminderDateKind }> =
      item.lastPremiumDueDate
        ? item.lastPremiumDueDate !== item.expiryDate
          ? [
              { date: item.lastPremiumDueDate, dateKind: "last_premium" },
              { date: item.expiryDate, dateKind: "maturity" },
            ]
          : [{ date: item.expiryDate, dateKind: "maturity" }]
        : [{ date: item.expiryDate, dateKind: "expiry" }];

    // Rule 5 & 6: owner + watchers, deduplicated per item, member, target date, and offset.
    const recipientIds = new Set<string>([
      item.ownerMemberId,
      ...(watchersByItem.get(item.id) ?? []),
    ]);

    for (const target of targets) {
      const daysLeft = diffDays(target.date, input.today);
      const match = matchReminderSchedule(daysLeft, offsets);

      if (!match) {
        continue;
      }

      for (const memberId of recipientIds) {
        if (!alertsEnabledByMember.get(memberId)) {
          continue;
        }

        const candidate: DueReminder = {
          itemId: item.id,
          memberId,
          expiryDate: target.date,
          dateKind: target.dateKind,
          daysLeft,
          daysBefore: match.daysBefore,
          kind: match.kind,
        };

        if (sentKeys.has(makeSentKey(candidate))) {
          continue;
        }

        due.push(candidate);
      }
    }
  }

  return due;
}
