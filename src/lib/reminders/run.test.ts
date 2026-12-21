import { describe, expect, it, vi } from "vitest";
import {
  notifyAdminsOnCronError,
  runReminders,
  type LoadedReminderData,
} from "@/lib/reminders/run";

const sampleData: LoadedReminderData = {
  items: [
    {
      id: "item-1",
      title: "Passport",
      ownerMemberId: "mem-1",
      categoryId: "cat-1",
      expiryDate: "2026-06-08",
      offsetsOverride: null,
    },
    {
      id: "item-2",
      title: "Insurance",
      ownerMemberId: "mem-2",
      categoryId: "cat-1",
      expiryDate: "2026-06-08",
      offsetsOverride: null,
    },
  ],
  categories: [{ id: "cat-1", name: "Passport", defaultOffsets: [30, 7, 1] }],
  watchers: [{ itemId: "item-1", memberId: "mem-3" }],
  members: [
    {
      id: "mem-1",
      name: "Asha",
      email: "asha@example.com",
      hasAlertsEnabled: true,
    },
    { id: "mem-2", name: "NoEmail", email: null, hasAlertsEnabled: true },
    {
      id: "mem-3",
      name: "Dhruv",
      email: "dhruv@example.com",
      hasAlertsEnabled: true,
    },
  ],
  sentLog: [
    {
      itemId: "item-1",
      memberId: "mem-3",
      expiryDate: "2026-06-08",
      daysBefore: 7,
    },
  ],
};

describe("runReminders", () => {
  it("computes due reminders, skips sent/missing-email recipients, and logs sent vs failed", async () => {
    const recorded: Array<{
      memberId: string;
      status: string;
      providerMsgId: string | null;
    }> = [];
    const sendEmailFn = vi.fn().mockResolvedValueOnce({
      ok: true,
      providerMsgId: "dry-run",
      dryRun: true,
    });

    const summary = await runReminders({
      today: "2026-06-01",
      dryRun: true,
      loadData: async () => sampleData,
      sendEmailFn,
      recordAttempt: async (entry) => {
        recorded.push({
          memberId: entry.memberId,
          status: entry.status,
          providerMsgId: entry.providerMsgId,
        });
      },
    });

    // item-1: mem-1 due (sent), mem-3 already in sentLog (skipped)
    // item-2: mem-2 due (skipped because email is null)
    expect(summary).toEqual({
      considered: 2,
      due: 2,
      sent: 1,
      failed: 0,
      skipped: 2,
    });
    expect(recorded).toEqual([
      { memberId: "mem-1", status: "sent", providerMsgId: "dry-run" },
    ]);
  });

  it("passes item notes into delivered reminder emails", async () => {
    const sendEmailFn = vi.fn().mockResolvedValueOnce({
      ok: true,
      providerMsgId: "msg_notes",
      dryRun: false,
    });

    await runReminders({
      today: "2026-06-01",
      dryRun: false,
      loadData: async () => ({
        ...sampleData,
        items: [
          {
            ...sampleData.items[0],
            notes: "Portal: https://www.passportindia.gov.in",
          },
        ],
        watchers: [],
        sentLog: [],
      }),
      sendEmailFn,
      recordAttempt: async () => {},
    });

    expect(sendEmailFn).toHaveBeenCalledWith(
      expect.objectContaining({
        text: expect.stringContaining(
          "Portal: https://www.passportindia.gov.in"
        ),
        html: expect.stringContaining(
          'href="https://www.passportindia.gov.in"'
        ),
      })
    );
  });

  it("logs failed status without incrementing sent when email delivery fails", async () => {
    const recorded: Array<{
      memberId: string;
      status: string;
      providerMsgId: string | null;
    }> = [];
    const sendEmailFn = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, error: "SMTP error" });

    const summary = await runReminders({
      today: "2026-06-01",
      dryRun: false,
      loadData: async () => ({
        ...sampleData,
        items: [sampleData.items[0]],
        watchers: [],
        sentLog: [],
      }),
      sendEmailFn,
      recordAttempt: async (entry) => {
        recorded.push({
          memberId: entry.memberId,
          status: entry.status,
          providerMsgId: entry.providerMsgId,
        });
      },
    });

    expect(summary).toEqual({
      considered: 1,
      due: 1,
      sent: 0,
      failed: 1,
      skipped: 0,
    });
    expect(recorded).toEqual([
      { memberId: "mem-1", status: "failed", providerMsgId: null },
    ]);
  });

  it("alerts admin members and logs the error when a delivery fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const sendEmailFn = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, error: "Domain not verified" })
      .mockResolvedValueOnce({
        ok: true,
        providerMsgId: "alert_1",
        dryRun: false,
      });

    const summary = await runReminders({
      today: "2026-06-01",
      dryRun: false,
      appUrl: "https://tracker.example.com",
      loadData: async () => ({
        ...sampleData,
        items: [sampleData.items[0]],
        watchers: [],
        members: [
          { ...sampleData.members[0], role: "member" },
          {
            id: "admin-1",
            name: "Admin",
            email: "admin@example.com",
            role: "admin",
            hasAlertsEnabled: false,
          },
        ],
        sentLog: [],
      }),
      sendEmailFn,
      recordAttempt: async () => {},
    });

    expect(summary.failed).toBe(1);
    expect(errorSpy).toHaveBeenCalledWith(
      "[reminders] Failed to send reminder email:",
      expect.objectContaining({ error: "Domain not verified" })
    );
    expect(sendEmailFn).toHaveBeenCalledTimes(2);
    expect(sendEmailFn).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        to: "admin@example.com",
        subject: expect.stringContaining("[Alert]"),
        html: expect.stringContaining("Domain not verified"),
      })
    );
    errorSpy.mockRestore();
  });

  it("sends a best-effort crash alert to admins without throwing", async () => {
    const sendEmailFn = vi.fn().mockResolvedValue({
      ok: true,
      providerMsgId: "crash_1",
      dryRun: false,
    });

    await notifyAdminsOnCronError(new Error("DB connection timeout"), {
      today: "2026-12-21",
      timeZone: "Asia/Kolkata",
      dryRun: false,
      loadAdminEmails: async () => ["admin@example.com"],
      sendEmailFn,
    });

    expect(sendEmailFn).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "admin@example.com",
        text: expect.stringContaining("DB connection timeout"),
      })
    );
  });
});
