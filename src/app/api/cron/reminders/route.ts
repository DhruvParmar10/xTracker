import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCronEnv } from "@/lib/env";
import { notifyAdminsOnCronError, runReminders } from "@/lib/reminders/run";

export function isAuthorizedCronRequest(
  authorizationHeader: string | null,
  cronSecret: string
): boolean {
  if (!authorizationHeader) {
    return false;
  }

  const expected = `Bearer ${cronSecret}`;
  const providedBuf = Buffer.from(authorizationHeader, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");

  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (!authHeader) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let cronSecret: string;
  try {
    cronSecret = getCronEnv().CRON_SECRET;
  } catch (error) {
    console.error("[cron/reminders] Invalid cron environment:", {
      error: error instanceof Error ? error.message : "Unknown error",
    });
    return NextResponse.json(
      { ok: false, error: "Cron configuration error" },
      { status: 500 }
    );
  }

  if (!isAuthorizedCronRequest(authHeader, cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const summary = await runReminders();
    return NextResponse.json({ ok: true, ...summary }, { status: 200 });
  } catch (error) {
    console.error("[cron/reminders] Reminder run failed:", {
      error: error instanceof Error ? error.message : "Unknown error",
    });
    await notifyAdminsOnCronError(error);
    return NextResponse.json(
      { ok: false, error: "Reminder run failed" },
      { status: 500 }
    );
  }
}
