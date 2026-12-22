import { describe, expect, it, vi } from "vitest";
import {
  buildCronFailureEmail,
  buildReminderEmail,
  formatNotesHtml,
  resolveAppUrl,
  sendEmail,
} from "@/lib/notify/email";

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
    expect(withSuffix.html).not.toContain("1930");
  });

  it("renders escaped HTML with optional dashboard link", () => {
    const email = buildReminderEmail({
      itemTitle: "Asha <Passport> & Visa",
      categoryName: "Travel",
      ownerName: "Asha",
      expiryDate: "2026-07-01",
      daysLeft: 10,
      kind: "upcoming",
      appUrl: "https://tracker.example.com/",
    });

    expect(email.html).toContain("Asha &lt;Passport&gt; &amp; Visa");
    expect(email.html).not.toContain("<Passport>");
    expect(email.html).toContain(
      'href="https://tracker.example.com/dashboard"'
    );
    expect(email.text).toContain("https://tracker.example.com/dashboard");
    expect(email.html).not.toContain(">Notes<");
  });

  it("includes notes with preserved newlines and clickable safe links", () => {
    const email = buildReminderEmail({
      itemTitle: "Dhruv · Passport",
      categoryName: "Passport",
      ownerName: "Dhruv",
      expiryDate: "2027-03-21",
      daysLeft: 90,
      kind: "upcoming",
      notes:
        "Renew online at https://www.passportindia.gov.in.\nBring <original> docs & photos.\njavascript:alert(1)",
    });

    expect(email.text).toContain(
      "Notes:\nRenew online at https://www.passportindia.gov.in."
    );
    expect(email.html).toContain(
      '<a href="https://www.passportindia.gov.in" target="_blank" rel="noopener noreferrer"'
    );
    expect(email.html).toContain("</a>.");
    expect(email.html).toContain("Bring &lt;original&gt; docs &amp; photos.");
    expect(email.html).toContain("<br />");
    expect(email.html).not.toContain('href="javascript:');
  });

  it("uses distinct copy for LIC last_premium and maturity reminders", () => {
    const lastPremium = buildReminderEmail({
      itemTitle: "Dhruv · LIC Policy · ••4821",
      categoryName: "LIC",
      ownerName: "Dhruv",
      expiryDate: "2035-01-10",
      dateKind: "last_premium",
      daysLeft: 7,
      kind: "upcoming",
    });
    expect(lastPremium.subject).toBe(
      "[Reminder] Dhruv · LIC Policy last premium due in 7 days"
    );
    expect(lastPremium.text).toContain("Last premium due: 10-01-2035");
    expect(lastPremium.text).not.toContain("4821");

    const maturity = buildReminderEmail({
      itemTitle: "Dhruv · LIC Policy · ••4821",
      categoryName: "LIC",
      ownerName: "Dhruv",
      expiryDate: "2040-01-10",
      dateKind: "maturity",
      daysLeft: 0,
      kind: "upcoming",
    });
    expect(maturity.subject).toBe(
      "[Due today] Dhruv · LIC Policy matures today (10-01-2040)"
    );
    expect(maturity.text).toContain("Maturity date (today): 10-01-2040");

    const matured = buildReminderEmail({
      itemTitle: "Dhruv · LIC Policy",
      categoryName: "LIC",
      ownerName: "Dhruv",
      expiryDate: "2040-01-10",
      dateKind: "maturity",
      daysLeft: -7,
      kind: "expired",
    });
    expect(matured.subject).toBe(
      "[Overdue] Dhruv · LIC Policy matured 7 days ago"
    );
    expect(matured.html).toContain("Maturity date");
  });
});

describe("formatNotesHtml", () => {
  it("returns empty string for blank notes", () => {
    expect(formatNotesHtml("   ")).toBe("");
  });
});

describe("cron failure email builder", () => {
  it("builds a cron failure summary email without ID suffixes", () => {
    const email = buildCronFailureEmail({
      today: "2026-12-21",
      timeZone: "Asia/Kolkata",
      considered: 4,
      due: 2,
      sent: 1,
      failed: 1,
      skipped: 0,
      errors: ["Domain not verified for Passport · ••1930"],
    });

    expect(email.subject).toContain("1 failure");
    expect(email.text).toContain("Domain not verified for Passport");
    expect(email.text).not.toContain("1930");
    expect(email.html).not.toContain("1930");
  });
});

describe("resolveAppUrl", () => {
  it("prefers explicit APP_URL, falls back to VERCEL_PROJECT_PRODUCTION_URL, and rejects unsafe schemes", () => {
    expect(
      resolveAppUrl({
        APP_URL: "https://app.example.com/",
        VERCEL_PROJECT_PRODUCTION_URL: "ignored.vercel.app",
      })
    ).toBe("https://app.example.com");
    expect(
      resolveAppUrl({
        VERCEL_PROJECT_PRODUCTION_URL: "x-tracker.vercel.app",
      })
    ).toBe("https://x-tracker.vercel.app");
    expect(resolveAppUrl({ APP_URL: "javascript:alert(1)" })).toBeNull();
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
        html: "<p>Body text</p>",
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
      html: "<p>Body text</p>",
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

  it("sends via Gmail SMTP and ignores mismatched Resend sender addresses", async () => {
    const sendMail = vi.fn().mockResolvedValue({ messageId: "<msg-42@gmail>" });

    const result = await sendEmail(
      {
        to: "watcher@example.com",
        subject: "[Reminder] Passport",
        text: "Body text",
        html: "<p>Body text</p>",
      },
      {
        dryRun: false,
        provider: "gmail",
        gmailUser: "family@gmail.com",
        gmailAppPassword: "abcd efgh ijkl mnop",
        from: "Family Tracker <onboarding@resend.dev>",
        smtpTransporter: { sendMail },
      }
    );

    expect(sendMail).toHaveBeenCalledWith({
      from: "Family Tracker <family@gmail.com>",
      to: "watcher@example.com",
      subject: "[Reminder] Passport",
      text: "Body text",
      html: "<p>Body text</p>",
    });
    expect(result).toEqual({
      ok: true,
      providerMsgId: "<msg-42@gmail>",
      dryRun: false,
    });
  });

  it("returns ok: false when Gmail SMTP throws", async () => {
    const sendMail = vi.fn().mockRejectedValue(new Error("Invalid login"));

    const result = await sendEmail(
      {
        to: "watcher@example.com",
        subject: "Test",
        text: "Test",
      },
      {
        dryRun: false,
        provider: "gmail",
        gmailUser: "family@gmail.com",
        gmailAppPassword: "bad",
        smtpTransporter: { sendMail },
      }
    );

    expect(result).toEqual({ ok: false, error: "Invalid login" });
  });
});
