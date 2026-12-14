"use server";

import { requireAdminOrThrow } from "@/lib/auth";
import { formatDisplayDate, getTodayInTimeZone } from "@/lib/dates";
import { sendEmail } from "@/lib/notify/email";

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

  const result = await sendEmail({
    to: admin.email,
    subject: "[Test] Family Expiry Tracker email reminder",
    text: [
      `Hello ${admin.name},`,
      ``,
      `This is a test reminder triggered from Family Expiry Tracker on ${formatDisplayDate(today)} (${timeZone}).`,
      `Your email reminder configuration is working.`,
    ].join("\n"),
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
