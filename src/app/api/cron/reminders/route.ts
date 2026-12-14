import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCronEnv } from "@/lib/env";
import { runReminders } from "@/lib/reminders/run";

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

  const { CRON_SECRET } = getCronEnv();

  if (!isAuthorizedCronRequest(authHeader, CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const summary = await runReminders();
  return NextResponse.json({ ok: true, ...summary }, { status: 200 });
}
