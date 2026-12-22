import nodemailer from "nodemailer";
import { Resend } from "resend";
import { formatDisplayDate } from "@/lib/dates";
import { getEmailEnv } from "@/lib/env";
import { stripIdSuffixForNotification } from "@/lib/items/title";

import type { ReminderDateKind } from "@/lib/reminders/compute";

export type ReminderEmailInput = {
  itemTitle: string;
  categoryName: string | null;
  ownerName: string;
  expiryDate: string;
  dateKind?: ReminderDateKind;
  daysLeft: number;
  kind: "upcoming" | "expired";
  notes?: string | null;
  appUrl?: string | null;
};

export type CronFailureEmailInput = {
  today: string;
  timeZone: string;
  considered?: number;
  due?: number;
  sent?: number;
  failed?: number;
  skipped?: number;
  errors: string[];
  appUrl?: string | null;
};

export type EmailContent = {
  subject: string;
  text: string;
  html: string;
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
      html?: string;
    }) => Promise<{
      data: { id: string } | null;
      error: { message: string } | null;
    }>;
  };
};

type SmtpTransporterLike = {
  sendMail: (payload: {
    from: string;
    to: string;
    subject: string;
    text: string;
    html?: string;
  }) => Promise<{ messageId?: string }>;
};

export type EmailProvider = "gmail" | "resend";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function sanitizeSafeAppUrl(raw: string | null | undefined): string | null {
  if (!raw) {
    return null;
  }
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.toString().replace(/\/$/, "");
  } catch {
    return null;
  }
}

/** Resolve the public app URL for deep links inside notification emails. */
export function resolveAppUrl(
  env: Record<string, string | undefined> = process.env
): string | null {
  const explicit = sanitizeSafeAppUrl(env.APP_URL);
  if (explicit) {
    return explicit;
  }
  const prodDomain = env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (prodDomain) {
    const candidate = prodDomain.startsWith("http")
      ? prodDomain
      : `https://${prodDomain}`;
    return sanitizeSafeAppUrl(candidate);
  }
  return null;
}

const URL_IN_TEXT_RE = /https?:\/\/[^\s<>"']+/gi;

/**
 * Escape plain-text notes for HTML email, preserve line breaks,
 * and convert valid `http(s)` URLs into clickable links.
 */
export function formatNotesHtml(notes: string): string {
  const trimmed = notes.trim();
  if (!trimmed) {
    return "";
  }

  let result = "";
  let lastIndex = 0;

  for (const match of trimmed.matchAll(URL_IN_TEXT_RE)) {
    const start = match.index ?? 0;
    const rawMatch = match[0];
    result += escapeHtml(trimmed.slice(lastIndex, start));

    const cleanUrl = rawMatch.replace(/[.,);:!?]+$/, "");
    const trailing = rawMatch.slice(cleanUrl.length);
    const safeUrl = sanitizeSafeAppUrl(cleanUrl);

    if (safeUrl) {
      const escapedHref = escapeHtml(cleanUrl);
      result += `<a href="${escapedHref}" target="_blank" rel="noopener noreferrer" style="color:#1d4ed8;text-decoration:underline;word-break:break-all;">${escapedHref}</a>${escapeHtml(trailing)}`;
    } else {
      result += escapeHtml(rawMatch);
    }

    lastIndex = start + rawMatch.length;
  }

  result += escapeHtml(trimmed.slice(lastIndex));
  return result.replace(/\r?\n/g, "<br />");
}

function renderEmailShell(input: {
  badgeLabel: string;
  badgeBg: string;
  badgeColor: string;
  heading: string;
  intro: string;
  rows: { label: string; value: string }[];
  notes?: string | null;
  footerNote: string;
  ctaLabel?: string;
  ctaUrl?: string | null;
}): string {
  const rowsHtml = input.rows
    .map(
      (row) => `
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #f1f5f9;font-size:13px;color:#64748b;width:130px;">${escapeHtml(row.label)}</td>
        <td style="padding:10px 0;border-bottom:1px solid #f1f5f9;font-size:14px;font-weight:600;color:#0f172a;">${escapeHtml(row.value)}</td>
      </tr>`
    )
    .join("");

  const formattedNotesHtml = input.notes ? formatNotesHtml(input.notes) : "";
  const notesHtml = formattedNotesHtml
    ? `<div style="margin-top:18px;padding:14px 16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:#64748b;margin-bottom:6px;">Notes</div>
        <div style="font-size:13px;line-height:1.55;color:#1e293b;">${formattedNotesHtml}</div>
      </div>`
    : "";

  const safeCtaUrl = sanitizeSafeAppUrl(input.ctaUrl);
  const ctaHtml =
    safeCtaUrl && input.ctaLabel
      ? `<div style="margin-top:24px;">
          <a href="${escapeHtml(safeCtaUrl)}" style="display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:11px 20px;border-radius:9999px;">${escapeHtml(input.ctaLabel)}</a>
        </div>`
      : "";

  return `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:24px 12px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
      <tr>
        <td style="padding:28px 28px 24px 28px;">
          <div style="font-size:12px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;color:#64748b;margin-bottom:12px;">Family Expiry Tracker</div>
          <span style="display:inline-block;background:${input.badgeBg};color:${input.badgeColor};font-size:12px;font-weight:700;padding:4px 10px;border-radius:9999px;margin-bottom:14px;">${escapeHtml(input.badgeLabel)}</span>
          <h1 style="margin:0 0 8px 0;font-size:20px;line-height:1.3;color:#0f172a;">${escapeHtml(input.heading)}</h1>
          <p style="margin:0 0 20px 0;font-size:14px;line-height:1.5;color:#475569;">${escapeHtml(input.intro)}</p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:1px solid #f1f5f9;">
            ${rowsHtml}
          </table>
          ${notesHtml}
          ${ctaHtml}
          <p style="margin:24px 0 0 0;font-size:12px;line-height:1.5;color:#64748b;">${escapeHtml(input.footerNote)}</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

/**
 * Build a reminder email subject, plain-text body, and HTML body.
 * Never includes ID numbers (Rule 6).
 */
export function buildReminderEmail(input: ReminderEmailInput): EmailContent {
  const categoryLine = input.categoryName
    ? `Category: ${input.categoryName}\n`
    : "";
  const safeTitle = stripIdSuffixForNotification(input.itemTitle);
  const formattedExpiryDate = formatDisplayDate(input.expiryDate);
  const trimmedNotes = input.notes?.trim() || "";
  const notesBlock = trimmedNotes ? `\n\nNotes:\n${trimmedNotes}` : "";
  const dashboardUrl = sanitizeSafeAppUrl(input.appUrl)
    ? `${sanitizeSafeAppUrl(input.appUrl)}/dashboard`
    : null;
  const linkLine = dashboardUrl ? `\nOpen dashboard: ${dashboardUrl}` : "";

  const dateKind = input.dateKind ?? "expiry";
  const rows: { label: string; value: string }[] = [
    { label: "Item", value: safeTitle },
    ...(input.categoryName
      ? [{ label: "Category", value: input.categoryName }]
      : []),
    { label: "Owner", value: input.ownerName },
  ];

  if (input.kind === "expired") {
    const overdueDays = Math.abs(input.daysLeft);
    const dayWord = overdueDays === 1 ? "day" : "days";
    const subject =
      dateKind === "last_premium"
        ? `[Overdue] ${safeTitle} last premium overdue by ${overdueDays} ${dayWord}`
        : dateKind === "maturity"
          ? `[Overdue] ${safeTitle} matured ${overdueDays} ${dayWord} ago`
          : `[Overdue] ${safeTitle} expired ${overdueDays} ${dayWord} ago`;
    const dateLabel =
      dateKind === "last_premium"
        ? "Last premium due"
        : dateKind === "maturity"
          ? "Maturity date"
          : "Expired on";
    const intro =
      dateKind === "last_premium"
        ? `The last premium was due on ${formattedExpiryDate}.`
        : dateKind === "maturity"
          ? `This policy matured on ${formattedExpiryDate}.`
          : `This item expired on ${formattedExpiryDate}.`;
    const footerNote =
      "Please renew it and mark it renewed in the app to stop weekly overdue reminders.";
    return {
      subject,
      text: [
        `Reminder from Family Expiry Tracker`,
        ``,
        `Item: ${safeTitle}`,
        `${categoryLine}Owner: ${input.ownerName}`,
        `${dateLabel}: ${formattedExpiryDate} (${overdueDays} ${dayWord} overdue)${notesBlock}`,
        ``,
        `${footerNote}${linkLine}`,
      ].join("\n"),
      html: renderEmailShell({
        badgeLabel: `${overdueDays} ${dayWord} overdue`,
        badgeBg: "#fee2e2",
        badgeColor: "#991b1b",
        heading: safeTitle,
        intro,
        rows: [
          ...rows,
          {
            label: dateLabel,
            value: `${formattedExpiryDate} (${overdueDays} ${dayWord} overdue)`,
          },
        ],
        notes: trimmedNotes || null,
        ctaLabel: "Open dashboard",
        ctaUrl: dashboardUrl,
        footerNote,
      }),
    };
  }

  if (input.daysLeft === 0) {
    const subject =
      dateKind === "last_premium"
        ? `[Due today] ${safeTitle} last premium due today (${formattedExpiryDate})`
        : dateKind === "maturity"
          ? `[Due today] ${safeTitle} matures today (${formattedExpiryDate})`
          : `[Due today] ${safeTitle} expires today (${formattedExpiryDate})`;
    const dateLabel =
      dateKind === "last_premium"
        ? "Last premium due"
        : dateKind === "maturity"
          ? "Maturity date"
          : "Expires on";
    const textDateLabel =
      dateKind === "expiry" ? "Expires today" : `${dateLabel} (today)`;
    const intro =
      dateKind === "last_premium"
        ? `The last premium is due today (${formattedExpiryDate}).`
        : dateKind === "maturity"
          ? `This policy matures today (${formattedExpiryDate}).`
          : `This item expires today (${formattedExpiryDate}).`;
    const footerNote = "Please renew it and mark it renewed in the app.";
    return {
      subject,
      text: [
        `Reminder from Family Expiry Tracker`,
        ``,
        `Item: ${safeTitle}`,
        `${categoryLine}Owner: ${input.ownerName}`,
        `${textDateLabel}: ${formattedExpiryDate}${notesBlock}`,
        ``,
        `${footerNote}${linkLine}`,
      ].join("\n"),
      html: renderEmailShell({
        badgeLabel: "Due today",
        badgeBg: "#fee2e2",
        badgeColor: "#991b1b",
        heading: safeTitle,
        intro,
        rows: [...rows, { label: dateLabel, value: formattedExpiryDate }],
        notes: trimmedNotes || null,
        ctaLabel: "Open dashboard",
        ctaUrl: dashboardUrl,
        footerNote,
      }),
    };
  }

  const dayWord = input.daysLeft === 1 ? "day" : "days";
  const isUrgent = input.daysLeft < 30;
  const subject =
    dateKind === "last_premium"
      ? `[Reminder] ${safeTitle} last premium due in ${input.daysLeft} ${dayWord}`
      : dateKind === "maturity"
        ? `[Reminder] ${safeTitle} matures in ${input.daysLeft} ${dayWord}`
        : `[Reminder] ${safeTitle} expires in ${input.daysLeft} ${dayWord}`;
  const dateLabel =
    dateKind === "last_premium"
      ? "Last premium due"
      : dateKind === "maturity"
        ? "Maturity date"
        : "Expires on";
  const intro =
    dateKind === "last_premium"
      ? `Upcoming last premium due reminder for your household.`
      : dateKind === "maturity"
        ? `Upcoming policy maturity reminder for your household.`
        : `Upcoming expiry reminder for your household.`;
  const footerNote =
    "Once renewed, open Family Expiry Tracker and mark the item as renewed.";
  return {
    subject,
    text: [
      `Reminder from Family Expiry Tracker`,
      ``,
      `Item: ${safeTitle}`,
      `${categoryLine}Owner: ${input.ownerName}`,
      `${dateLabel}: ${formattedExpiryDate} (${input.daysLeft} ${dayWord} left)${notesBlock}`,
      ``,
      `${footerNote}${linkLine}`,
    ].join("\n"),
    html: renderEmailShell({
      badgeLabel: `${input.daysLeft} ${dayWord} left`,
      badgeBg: isUrgent ? "#fee2e2" : "#fef3c7",
      badgeColor: isUrgent ? "#991b1b" : "#92400e",
      heading: safeTitle,
      intro,
      rows: [
        ...rows,
        {
          label: dateLabel,
          value: `${formattedExpiryDate} (${input.daysLeft} ${dayWord} left)`,
        },
      ],
      notes: trimmedNotes || null,
      ctaLabel: "Open dashboard",
      ctaUrl: dashboardUrl,
      footerNote,
    }),
  };
}

/**
 * Build an admin alert email summarizing failed reminder deliveries or a crashed cron run.
 * Never includes member email addresses or document ID numbers.
 */
export function buildCronFailureEmail(
  input: CronFailureEmailInput
): EmailContent {
  const formattedToday = formatDisplayDate(input.today);
  const dashboardUrl = sanitizeSafeAppUrl(input.appUrl)
    ? `${sanitizeSafeAppUrl(input.appUrl)}/dashboard`
    : null;
  const failedCount = input.failed ?? input.errors.length;
  const sanitizedErrors = input.errors
    .slice(0, 10)
    .map((err) => stripIdSuffixForNotification(err).slice(0, 200));

  const rows: { label: string; value: string }[] = [
    { label: "Date", value: `${formattedToday} (${input.timeZone})` },
    ...(input.considered !== undefined
      ? [{ label: "Considered", value: String(input.considered) }]
      : []),
    ...(input.due !== undefined
      ? [{ label: "Due", value: String(input.due) }]
      : []),
    ...(input.sent !== undefined
      ? [{ label: "Sent", value: String(input.sent) }]
      : []),
    { label: "Failed", value: String(failedCount) },
    ...(input.skipped !== undefined
      ? [{ label: "Skipped", value: String(input.skipped) }]
      : []),
    ...(sanitizedErrors.length > 0
      ? [{ label: "Errors", value: sanitizedErrors.join(" | ") }]
      : []),
  ];

  const footerNote =
    "Check Vercel function logs and Resend delivery logs for full details. Failed items will be retried on the next run.";
  const linkLine = dashboardUrl ? `\nOpen dashboard: ${dashboardUrl}` : "";

  return {
    subject: `[Alert] Reminder cron had ${failedCount} failure${failedCount === 1 ? "" : "s"} (${formattedToday})`,
    text: [
      `Family Expiry Tracker reminder run reported errors.`,
      ``,
      ...rows.map((row) => `${row.label}: ${row.value}`),
      ``,
      `${footerNote}${linkLine}`,
    ].join("\n"),
    html: renderEmailShell({
      badgeLabel: `${failedCount} failure${failedCount === 1 ? "" : "s"}`,
      badgeBg: "#fee2e2",
      badgeColor: "#991b1b",
      heading: "Reminder cron reported errors",
      intro: "One or more reminder emails failed during the scheduled run.",
      rows,
      ctaLabel: "Open dashboard",
      ctaUrl: dashboardUrl,
      footerNote,
    }),
  };
}

function resolveGmailFrom(gmailUser: string, configuredFrom?: string): string {
  const trimmed = configuredFrom?.trim();
  if (trimmed && trimmed.toLowerCase().includes(gmailUser.toLowerCase())) {
    return trimmed;
  }
  return `Family Tracker <${gmailUser}>`;
}

/**
 * Send an email via Gmail SMTP (`nodemailer`) or Resend, or log the message
 * when `DRY_RUN_NOTIFICATIONS` is true.
 * Auto-selects Gmail when `GMAIL_USER` + `GMAIL_APP_PASSWORD` are configured
 * (unless `EMAIL_PROVIDER` is explicitly set).
 */
export async function sendEmail(
  input: {
    to: string;
    subject: string;
    text: string;
    html?: string;
  },
  options?: {
    dryRun?: boolean;
    provider?: EmailProvider;
    apiKey?: string;
    from?: string;
    gmailUser?: string;
    gmailAppPassword?: string;
    resendClient?: ResendLike;
    smtpTransporter?: SmtpTransporterLike;
  }
): Promise<SendEmailResult> {
  let dryRun = options?.dryRun;
  let provider = options?.provider;
  let apiKey = options?.apiKey;
  let from = options?.from;
  let gmailUser = options?.gmailUser;
  let gmailAppPassword = options?.gmailAppPassword;

  const hasInjectedClient = Boolean(
    options?.resendClient || options?.smtpTransporter
  );

  if (
    dryRun === undefined ||
    (!dryRun && !hasInjectedClient && (!provider || (!apiKey && !gmailUser)))
  ) {
    const env = getEmailEnv();
    dryRun = dryRun ?? env.DRY_RUN_NOTIFICATIONS;
    provider = provider ?? env.provider;
    apiKey = apiKey ?? env.RESEND_API_KEY;
    from = from ?? env.EMAIL_FROM;
    gmailUser = gmailUser ?? env.GMAIL_USER;
    gmailAppPassword = gmailAppPassword ?? env.GMAIL_APP_PASSWORD;
  }

  if (dryRun) {
    console.info("[DRY_RUN_NOTIFICATIONS] Email suppressed:", {
      subject: input.subject,
      text: input.text,
    });
    return { ok: true, providerMsgId: "dry-run", dryRun: true };
  }

  const effectiveProvider: EmailProvider =
    provider ??
    (options?.smtpTransporter || (gmailUser && gmailAppPassword)
      ? "gmail"
      : "resend");

  if (effectiveProvider === "gmail") {
    if (!options?.smtpTransporter && (!gmailUser || !gmailAppPassword)) {
      return {
        ok: false,
        error: "GMAIL_USER and GMAIL_APP_PASSWORD are not configured",
      };
    }

    const sender = gmailUser
      ? resolveGmailFrom(gmailUser, from)
      : (from ?? "Family Tracker");
    const transporter =
      options?.smtpTransporter ??
      nodemailer.createTransport({
        service: "gmail",
        auth: {
          user: gmailUser,
          pass: (gmailAppPassword ?? "").replace(/\s+/g, ""),
        },
      });

    try {
      const info = await transporter.sendMail({
        from: sender,
        to: input.to,
        subject: input.subject,
        text: input.text,
        ...(input.html ? { html: input.html } : {}),
      });

      return {
        ok: true,
        providerMsgId: info.messageId || "gmail-sent",
        dryRun: false,
      };
    } catch (error) {
      return {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "Failed to send email via Gmail SMTP",
      };
    }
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
      ...(input.html ? { html: input.html } : {}),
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
