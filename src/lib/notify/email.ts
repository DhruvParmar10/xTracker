import { Resend } from "resend";
import { formatDisplayDate } from "@/lib/dates";
import { getEmailEnv } from "@/lib/env";
import { stripIdSuffixForNotification } from "@/lib/items/title";

export type ReminderEmailInput = {
  itemTitle: string;
  categoryName: string | null;
  ownerName: string;
  expiryDate: string;
  daysLeft: number;
  kind: "upcoming" | "expired";
};

export type SendEmailResult =
  | { ok: true; providerMsgId: string; dryRun: boolean }
  | { ok: false; error: string };

type ResendLike = {
  emails: {
    send: (payload: {
      from: string;
      to: string;
      subject: string;
      text: string;
    }) => Promise<{
      data: { id: string } | null;
      error: { message: string } | null;
    }>;
  };
};

/**
 * Build a reminder email subject and plain-text body.
 * Never includes ID numbers (Rule 6).
 */
export function buildReminderEmail(input: ReminderEmailInput): {
  subject: string;
  text: string;
} {
  const categoryLine = input.categoryName
    ? `Category: ${input.categoryName}\n`
    : "";
  const safeTitle = stripIdSuffixForNotification(input.itemTitle);
  const formattedExpiryDate = formatDisplayDate(input.expiryDate);

  if (input.kind === "expired") {
    const overdueDays = Math.abs(input.daysLeft);
    const dayWord = overdueDays === 1 ? "day" : "days";
    return {
      subject: `[Overdue] ${safeTitle} expired ${overdueDays} ${dayWord} ago`,
      text: [
        `Reminder from Family Expiry Tracker`,
        ``,
        `Item: ${safeTitle}`,
        `${categoryLine}Owner: ${input.ownerName}`,
        `Expired on: ${formattedExpiryDate} (${overdueDays} ${dayWord} overdue)`,
        ``,
        `Please renew it and mark it renewed in the app to stop weekly overdue reminders.`,
      ].join("\n"),
    };
  }

  if (input.daysLeft === 0) {
    return {
      subject: `[Due today] ${safeTitle} expires today (${formattedExpiryDate})`,
      text: [
        `Reminder from Family Expiry Tracker`,
        ``,
        `Item: ${safeTitle}`,
        `${categoryLine}Owner: ${input.ownerName}`,
        `Expires today: ${formattedExpiryDate}`,
        ``,
        `Please renew it and mark it renewed in the app.`,
      ].join("\n"),
    };
  }

  const dayWord = input.daysLeft === 1 ? "day" : "days";
  return {
    subject: `[Reminder] ${safeTitle} expires in ${input.daysLeft} ${dayWord}`,
    text: [
      `Reminder from Family Expiry Tracker`,
      ``,
      `Item: ${safeTitle}`,
      `${categoryLine}Owner: ${input.ownerName}`,
      `Expires on: ${formattedExpiryDate} (${input.daysLeft} ${dayWord} left)`,
      ``,
      `Once renewed, open Family Expiry Tracker and mark the item as renewed.`,
    ].join("\n"),
  };
}

/**
 * Send an email via Resend, or log the message when `DRY_RUN_NOTIFICATIONS` is true.
 */
export async function sendEmail(
  input: {
    to: string;
    subject: string;
    text: string;
  },
  options?: {
    dryRun?: boolean;
    apiKey?: string;
    from?: string;
    resendClient?: ResendLike;
  }
): Promise<SendEmailResult> {
  let dryRun = options?.dryRun;
  let apiKey = options?.apiKey;
  let from = options?.from;

  if (
    dryRun === undefined ||
    (!dryRun && (!apiKey || !from) && !options?.resendClient)
  ) {
    const env = getEmailEnv();
    dryRun = dryRun ?? env.DRY_RUN_NOTIFICATIONS;
    apiKey = apiKey ?? env.RESEND_API_KEY;
    from = from ?? env.EMAIL_FROM;
  }

  if (dryRun) {
    console.info("[DRY_RUN_NOTIFICATIONS] Email suppressed:", {
      subject: input.subject,
      text: input.text,
    });
    return { ok: true, providerMsgId: "dry-run", dryRun: true };
  }

  if (!from) {
    return { ok: false, error: "EMAIL_FROM is not configured" };
  }

  const client = options?.resendClient ?? new Resend(apiKey);

  try {
    const { data, error } = await client.emails.send({
      from,
      to: input.to,
      subject: input.subject,
      text: input.text,
    });

    if (error) {
      return { ok: false, error: error.message };
    }

    return {
      ok: true,
      providerMsgId: data?.id ?? "resend-sent",
      dryRun: false,
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to send email via Resend",
    };
  }
}
