"use server";

import { requireAdminOrThrow } from "@/lib/auth";
import { getTodayInTimeZone } from "@/lib/dates";
import {
  buildTestReminderEmail,
  resolveAppUrl,
  sendEmail,
} from "@/lib/notify/email";

export type TestReminderResult =
  { ok: true; message: string } | { ok: false; error: string };

/** Send a test reminder email exclusively to the currently signed-in admin member. */
export async function sendTestReminderAction(): Promise<TestReminderResult> {
  const admin = await requireAdminOrThrow();

  if (!admin.email) {
    return {
      ok: false,
      error: "Your member profile does not have an email address.",
    };
  }

  const timeZone = process.env.APP_TIMEZONE || "Asia/Kolkata";
  const today = getTodayInTimeZone(timeZone);
  const email = buildTestReminderEmail({
    memberName: admin.name,
    today,
    timeZone,
    appUrl: resolveAppUrl(),
  });

  const result = await sendEmail({
    to: admin.email,
    subject: email.subject,
    text: email.text,
    html: email.html,
  });

  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  if (result.dryRun) {
    return {
      ok: true,
      message: `Dry-run mode active: test reminder for ${admin.email} was logged on the server.`,
    };
  }

  return {
    ok: true,
    message: `Test reminder sent to ${admin.email} (id: ${result.providerMsgId}).`,
  };
}
