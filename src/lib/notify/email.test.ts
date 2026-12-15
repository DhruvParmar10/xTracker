import { describe, expect, it, vi } from "vitest";
import { buildReminderEmail, sendEmail } from "@/lib/notify/email";

describe("buildReminderEmail", () => {
  it("formats upcoming reminder emails without ID numbers", () => {
    const email = buildReminderEmail({
      itemTitle: "Asha Passport",
      categoryName: "Passport",
      ownerName: "Asha",
      expiryDate: "2026-07-01",
      daysLeft: 30,
      kind: "upcoming",
    });

    expect(email.subject).toBe("[Reminder] Asha Passport expires in 30 days");
    expect(email.text).toContain("Category: Passport");
    expect(email.text).toContain("Owner: Asha");
    expect(email.text).toContain("01-07-2026 (30 days left)");
  });

  it("formats expiry day and overdue reminder emails", () => {
    const dueToday = buildReminderEmail({
      itemTitle: "PUC Certificate",
      categoryName: null,
      ownerName: "Dhruv",
      expiryDate: "2026-06-01",
      daysLeft: 0,
      kind: "upcoming",
    });
    expect(dueToday.subject).toBe(
      "[Due today] PUC Certificate expires today (01-06-2026)"
    );

    const overdue = buildReminderEmail({
      itemTitle: "Health Insurance",
      categoryName: "Health insurance",
      ownerName: "Dhruv",
      expiryDate: "2026-05-25",
      daysLeft: -7,
      kind: "expired",
    });
    expect(overdue.subject).toBe(
      "[Overdue] Health Insurance expired 7 days ago"
    );
    expect(overdue.text).toContain("7 days overdue");

    const withSuffix = buildReminderEmail({
      itemTitle: "Dhruv Parmar · Passport · ••1930",
      categoryName: "Passport",
      ownerName: "Dhruv Parmar",
      expiryDate: "2034-08-11",
      daysLeft: 15,
      kind: "upcoming",
    });
    expect(withSuffix.subject).toBe(
      "[Reminder] Dhruv Parmar · Passport expires in 15 days"
    );
    expect(withSuffix.text).not.toContain("1930");
  });
});

describe("sendEmail", () => {
  it("logs and skips sending when dryRun is true", async () => {
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    const mockSend = vi.fn();

    const result = await sendEmail(
      {
        to: "asha@example.com",
        subject: "[Reminder] Passport",
        text: "Body text",
      },
      {
        dryRun: true,
        resendClient: { emails: { send: mockSend } },
      }
    );

    expect(result).toEqual({
      ok: true,
      providerMsgId: "dry-run",
      dryRun: true,
    });
    expect(mockSend).not.toHaveBeenCalled();
    expect(infoSpy).toHaveBeenCalledOnce();
    infoSpy.mockRestore();
  });

  it("sends via Resend when dryRun is false", async () => {
    const mockSend = vi.fn().mockResolvedValue({
      data: { id: "msg_123" },
      error: null,
    });

    const result = await sendEmail(
      {
        to: "asha@example.com",
        subject: "[Reminder] Passport",
        text: "Body text",
      },
      {
        dryRun: false,
        from: "Family Tracker <reminders@example.com>",
        resendClient: { emails: { send: mockSend } },
      }
    );

    expect(mockSend).toHaveBeenCalledWith({
      from: "Family Tracker <reminders@example.com>",
      to: "asha@example.com",
      subject: "[Reminder] Passport",
      text: "Body text",
    });
    expect(result).toEqual({
      ok: true,
      providerMsgId: "msg_123",
      dryRun: false,
    });
  });

  it("returns ok: false when Resend returns an error", async () => {
    const mockSend = vi.fn().mockResolvedValue({
      data: null,
      error: { message: "Invalid sender" },
    });

    const result = await sendEmail(
      {
        to: "asha@example.com",
        subject: "Test",
        text: "Test",
      },
      {
        dryRun: false,
        from: "reminders@example.com",
        resendClient: { emails: { send: mockSend } },
      }
    );

    expect(result).toEqual({ ok: false, error: "Invalid sender" });
  });
});
