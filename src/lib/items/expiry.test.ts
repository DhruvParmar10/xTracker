import { describe, expect, it } from "vitest";
import { diffDays, getTodayInTimeZone, isValidIsoDate } from "@/lib/dates";
import { getExpiryStatus } from "@/lib/items/expiry";

describe("date helpers", () => {
  it("validates calendar dates strictly", () => {
    expect(isValidIsoDate("2026-02-28")).toBe(true);
    expect(isValidIsoDate("2024-02-29")).toBe(true);
    expect(isValidIsoDate("2026-02-29")).toBe(false);
    expect(isValidIsoDate("2026-13-01")).toBe(false);
    expect(isValidIsoDate("13-12-2026")).toBe(false);
  });

  it("computes whole-day differences across months, years, and leap days", () => {
    expect(diffDays("2024-03-01", "2024-02-28")).toBe(2);
    expect(diffDays("2025-03-01", "2025-02-28")).toBe(1);
    expect(diffDays("2027-01-02", "2026-12-31")).toBe(2);
    expect(diffDays("2026-12-01", "2026-12-10")).toBe(-9);
  });

  it("formats today in Asia/Kolkata timezone", () => {
    // 2026-12-13T19:00:00Z is already 2026-12-14 00:30 IST (+05:30)
    const utcEvening = new Date("2026-12-13T19:00:00Z");
    expect(getTodayInTimeZone("Asia/Kolkata", utcEvening)).toBe("2026-12-14");
    expect(getTodayInTimeZone("UTC", utcEvening)).toBe("2026-12-13");
  });
});

describe("getExpiryStatus colour bands", () => {
  const today = "2026-06-01";

  it("returns red when expired", () => {
    expect(getExpiryStatus("2026-05-31", today)).toEqual({
      band: "red",
      daysLeft: -1,
      label: "Expired 1d ago",
    });
    expect(getExpiryStatus("2026-05-25", today)).toEqual({
      band: "red",
      daysLeft: -7,
      label: "Expired 7d ago",
    });
  });

  it("returns red on expiry day and under 30 days", () => {
    expect(getExpiryStatus("2026-06-01", today)).toEqual({
      band: "red",
      daysLeft: 0,
      label: "Expires today",
    });
    expect(getExpiryStatus("2026-06-30", today)).toEqual({
      band: "red",
      daysLeft: 29,
      label: "29d left",
    });
  });

  it("returns amber from 30 days through 89 days", () => {
    expect(getExpiryStatus("2026-07-01", today)).toEqual({
      band: "amber",
      daysLeft: 30,
      label: "30d left",
    });
    expect(getExpiryStatus("2026-08-29", today)).toEqual({
      band: "amber",
      daysLeft: 89,
      label: "89d left",
    });
  });

  it("returns green at 90 days and above", () => {
    expect(getExpiryStatus("2026-08-30", today)).toEqual({
      band: "green",
      daysLeft: 90,
      label: "90d left",
    });
    expect(getExpiryStatus("2027-06-01", today)).toEqual({
      band: "green",
      daysLeft: 365,
      label: "365d left",
    });
  });
});
