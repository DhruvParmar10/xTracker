import { and, eq, isNotNull } from "drizzle-orm";
import {
  categories,
  getDb,
  items,
  itemWatchers,
  members,
  notificationLogs,
} from "@/db";
import { getTodayInTimeZone } from "@/lib/dates";
import { getEmailEnv } from "@/lib/env";
import {
  buildCronFailureEmail,
  buildReminderEmail,
  resolveAppUrl,
  sendEmail,
  type SendEmailResult,
} from "@/lib/notify/email";
import {
  computeDueReminders,
  type SentLogInput,
} from "@/lib/reminders/compute";

export type ReminderRunSummary = {
  considered: number;
  due: number;
  sent: number;
  failed: number;
  skipped: number;
};

export type LoadedReminderData = {
  items: {
    id: string;
    title: string;
    ownerMemberId: string;
    categoryId: string | null;
    lastPremiumDueDate?: string | null;
    expiryDate: string;
    offsetsOverride: number[] | null;
    notes?: string | null;
  }[];
  categories: { id: string; name: string; defaultOffsets: number[] }[];
  watchers: { itemId: string; memberId: string }[];
  members: {
    id: string;
    name: string;
    email: string | null;
    role?: "admin" | "member";
    hasAlertsEnabled: boolean;
  }[];
  sentLog: SentLogInput[];
};

export type ReminderRunDeps = {
  today?: string;
  dryRun?: boolean;
  appUrl?: string | null;
  loadData?: () => Promise<LoadedReminderData>;
  sendEmailFn?: (input: {
    to: string;
    subject: string;
    text: string;
    html?: string;
  }) => Promise<SendEmailResult>;
  recordAttempt?: (entry: {
    itemId: string;
    memberId: string;
    expiryDate: string;
    daysBefore: number;
    status: "sent" | "failed";
    providerMsgId: string | null;
  }) => Promise<void>;
};

async function loadDataFromDb(): Promise<LoadedReminderData> {
  const db = getDb();

  const [itemRows, categoryRows, watcherRows, memberRows, sentRows] =
    await Promise.all([
      db
        .select({
          id: items.id,
          title: items.title,
          ownerMemberId: items.ownerMemberId,
          categoryId: items.categoryId,
          lastPremiumDueDate: items.lastPremiumDueDate,
          expiryDate: items.expiryDate,
          offsetsOverride: items.offsetsOverride,
          notes: items.notes,
        })
        .from(items),
      db
        .select({
          id: categories.id,
          name: categories.name,
          defaultOffsets: categories.defaultOffsets,
        })
        .from(categories),
      db
        .select({
          itemId: itemWatchers.itemId,
          memberId: itemWatchers.memberId,
        })
        .from(itemWatchers),
      db
        .select({
          id: members.id,
          name: members.name,
          email: members.email,
          role: members.role,
          hasAlertsEnabled: members.hasAlertsEnabled,
        })
        .from(members),
      db
        .select({
          itemId: notificationLogs.itemId,
          memberId: notificationLogs.memberId,
          expiryDate: notificationLogs.expiryDate,
          daysBefore: notificationLogs.daysBefore,
        })
        .from(notificationLogs)
        .where(eq(notificationLogs.status, "sent")),
    ]);

  return {
    items: itemRows,
    categories: categoryRows,
    watchers: watcherRows,
    members: memberRows,
    sentLog: sentRows,
  };
}

async function recordAttemptInDb(entry: {
  itemId: string;
  memberId: string;
  expiryDate: string;
  daysBefore: number;
  status: "sent" | "failed";
  providerMsgId: string | null;
}): Promise<void> {
  const db = getDb();
  const values = {
    itemId: entry.itemId,
    memberId: entry.memberId,
    expiryDate: entry.expiryDate,
    daysBefore: entry.daysBefore,
    channel: "email" as const,
    status: entry.status,
    providerMsgId: entry.providerMsgId,
  };

  if (entry.status === "sent") {
    await db.insert(notificationLogs).values(values).onConflictDoNothing();
    return;
  }

  await db.insert(notificationLogs).values(values);
}

/**
 * Load active household items, compute due reminders, send emails via Resend
 * (respecting `DRY_RUN_NOTIFICATIONS`), log attempts, and return summary counts.
 */
export async function runReminders(
  deps?: ReminderRunDeps
): Promise<ReminderRunSummary> {
  const timeZone = process.env.APP_TIMEZONE || "Asia/Kolkata";
  const today = deps?.today ?? getTodayInTimeZone(timeZone);
  const dryRun = deps?.dryRun ?? getEmailEnv().DRY_RUN_NOTIFICATIONS;
  const appUrl = deps?.appUrl !== undefined ? deps.appUrl : resolveAppUrl();

  const data = await (deps?.loadData ? deps.loadData() : loadDataFromDb());

  const categoryOffsets: Record<string, number[]> = {};
  const categoryNameById = new Map<string, string>();
  for (const cat of data.categories) {
    categoryOffsets[cat.id] = cat.defaultOffsets;
    categoryNameById.set(cat.id, cat.name);
  }

  const itemById = new Map(data.items.map((item) => [item.id, item]));
  const memberById = new Map(data.members.map((member) => [member.id, member]));

  const computeInput = {
    today,
    items: data.items,
    categoryOffsets,
    watchers: data.watchers,
    members: data.members,
  };

  const allMatching = computeDueReminders({ ...computeInput, sentLog: [] });
  const due = computeDueReminders({ ...computeInput, sentLog: data.sentLog });

  let sent = 0;
  let failed = 0;
  let skipped = allMatching.length - due.length;
  const failureErrors: string[] = [];

  const deliver =
    deps?.sendEmailFn ??
    ((email: { to: string; subject: string; text: string; html?: string }) =>
      sendEmail(email, { dryRun }));
  const logAttempt = deps?.recordAttempt ?? recordAttemptInDb;

  for (const reminder of due) {
    const item = itemById.get(reminder.itemId);
    const member = memberById.get(reminder.memberId);

    if (!item || !member || !member.email) {
      skipped += 1;
      continue;
    }

    const ownerName =
      memberById.get(item.ownerMemberId)?.name ?? "Household member";
    const categoryName = item.categoryId
      ? (categoryNameById.get(item.categoryId) ?? null)
      : null;

    const email = buildReminderEmail({
      itemTitle: item.title,
      categoryName,
      ownerName,
      expiryDate: reminder.expiryDate,
      dateKind: reminder.dateKind,
      daysLeft: reminder.daysLeft,
      kind: reminder.kind,
      notes: item.notes ?? null,
      appUrl,
    });

    const result = await deliver({
      to: member.email,
      subject: email.subject,
      text: email.text,
      html: email.html,
    });

    if (result.ok) {
      await logAttempt({
        itemId: reminder.itemId,
        memberId: reminder.memberId,
        expiryDate: reminder.expiryDate,
        daysBefore: reminder.daysBefore,
        status: "sent",
        providerMsgId: result.providerMsgId,
      });
      sent += 1;
    } else {
      console.error("[reminders] Failed to send reminder email:", {
        itemId: reminder.itemId,
        memberId: reminder.memberId,
        daysBefore: reminder.daysBefore,
        error: result.error,
      });
      failureErrors.push(result.error);
      await logAttempt({
        itemId: reminder.itemId,
        memberId: reminder.memberId,
        expiryDate: reminder.expiryDate,
        daysBefore: reminder.daysBefore,
        status: "failed",
        providerMsgId: null,
      });
      failed += 1;
    }
  }

  const summary: ReminderRunSummary = {
    considered: data.items.length,
    due: due.length,
    sent,
    failed,
    skipped,
  };

  if (failed > 0) {
    const adminEmails = data.members
      .filter((member) => member.role === "admin" && Boolean(member.email))
      .map((member) => member.email as string);

    if (adminEmails.length > 0) {
      const alertEmail = buildCronFailureEmail({
        today,
        timeZone,
        ...summary,
        errors: Array.from(new Set(failureErrors)),
        appUrl,
      });

      for (const to of adminEmails) {
        try {
          const alertResult = await deliver({
            to,
            subject: alertEmail.subject,
            text: alertEmail.text,
            html: alertEmail.html,
          });
          if (!alertResult.ok) {
            console.error("[reminders] Failed to send admin failure alert:", {
              error: alertResult.error,
            });
          }
        } catch (alertError) {
          console.error("[reminders] Error sending admin failure alert:", {
            error:
              alertError instanceof Error
                ? alertError.message
                : "Unknown error",
          });
        }
      }
    }
  }

  return summary;
}

/**
 * Best-effort alert to admins when the reminder cron throws before returning a summary.
 * Never rethrows so the caller can return a clean HTTP 500 response.
 */
export async function notifyAdminsOnCronError(
  error: unknown,
  deps?: {
    today?: string;
    timeZone?: string;
    dryRun?: boolean;
    appUrl?: string | null;
    loadAdminEmails?: () => Promise<string[]>;
    sendEmailFn?: (input: {
      to: string;
      subject: string;
      text: string;
      html?: string;
    }) => Promise<SendEmailResult>;
  }
): Promise<void> {
  try {
    const timeZone =
      deps?.timeZone ?? (process.env.APP_TIMEZONE || "Asia/Kolkata");
    const today = deps?.today ?? getTodayInTimeZone(timeZone);
    const appUrl = deps?.appUrl !== undefined ? deps.appUrl : resolveAppUrl();
    const message =
      error instanceof Error ? error.message : "Unexpected reminder cron error";

    const adminEmails = deps?.loadAdminEmails
      ? await deps.loadAdminEmails()
      : (
          await getDb()
            .select({ email: members.email })
            .from(members)
            .where(and(eq(members.role, "admin"), isNotNull(members.email)))
        )
          .map((row) => row.email)
          .filter((email): email is string => Boolean(email));

    if (adminEmails.length === 0) {
      return;
    }

    const dryRun = deps?.dryRun ?? getEmailEnv().DRY_RUN_NOTIFICATIONS;
    const deliver =
      deps?.sendEmailFn ??
      ((email: { to: string; subject: string; text: string; html?: string }) =>
        sendEmail(email, { dryRun }));

    const alertEmail = buildCronFailureEmail({
      today,
      timeZone,
      failed: 1,
      errors: [message],
      appUrl,
    });

    for (const to of adminEmails) {
      const alertResult = await deliver({
        to,
        subject: alertEmail.subject,
        text: alertEmail.text,
        html: alertEmail.html,
      });
      if (!alertResult.ok) {
        console.error("[reminders] Failed to send cron crash alert:", {
          error: alertResult.error,
        });
      }
    }
  } catch (alertError) {
    console.error("[reminders] Error notifying admins of cron failure:", {
      error: alertError instanceof Error ? alertError.message : "Unknown error",
    });
  }
}
