import { afterEach, describe, expect, it, vi } from "vitest";
import { GET, isAuthorizedCronRequest } from "@/app/api/cron/reminders/route";
import * as runModule from "@/lib/reminders/run";

describe("cron reminders authorization", () => {
  it("validates Bearer CRON_SECRET in constant time", () => {
    expect(isAuthorizedCronRequest(null, "secret-123")).toBe(false);
    expect(isAuthorizedCronRequest("Bearer wrong", "secret-123")).toBe(false);
    expect(isAuthorizedCronRequest("Basic secret-123", "secret-123")).toBe(
      false
    );
    expect(isAuthorizedCronRequest("Bearer secret-123", "secret-123")).toBe(
      true
    );
  });
});

describe("GET /api/cron/reminders", () => {
  const originalSecret = process.env.CRON_SECRET;

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalSecret === undefined) {
      delete process.env.CRON_SECRET;
    } else {
      process.env.CRON_SECRET = originalSecret;
    }
  });

  it("rejects unauthorized requests with 401", async () => {
    process.env.CRON_SECRET = "test-cron-secret";

    const res = await GET(
      new Request("http://localhost:3000/api/cron/reminders")
    );
    expect(res.status).toBe(401);
  });

  it("runs reminders and returns summary when authorized", async () => {
    process.env.CRON_SECRET = "test-cron-secret";
    const spy = vi.spyOn(runModule, "runReminders").mockResolvedValue({
      considered: 3,
      due: 2,
      sent: 2,
      failed: 0,
      skipped: 1,
    });

    const res = await GET(
      new Request("http://localhost:3000/api/cron/reminders", {
        headers: { authorization: "Bearer test-cron-secret" },
      })
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      considered: 3,
      due: 2,
      sent: 2,
      failed: 0,
      skipped: 1,
    });
    expect(spy).toHaveBeenCalledOnce();
  });

  it("alerts admins and returns 500 when runReminders throws", async () => {
    process.env.CRON_SECRET = "test-cron-secret";
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const err = new Error("DB down");
    vi.spyOn(runModule, "runReminders").mockRejectedValue(err);
    const alertSpy = vi
      .spyOn(runModule, "notifyAdminsOnCronError")
      .mockResolvedValue();

    const res = await GET(
      new Request("http://localhost:3000/api/cron/reminders", {
        headers: { authorization: "Bearer test-cron-secret" },
      })
    );

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      ok: false,
      error: "Reminder run failed",
    });
    expect(alertSpy).toHaveBeenCalledWith(err);
    errorSpy.mockRestore();
  });
});
