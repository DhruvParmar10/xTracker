import { describe, expect, it } from "vitest";
import {
  formatDisplayDate,
  normalizeDateInputToIso,
  parseDisplayDateToIso,
} from "@/lib/dates";
import { categorySchema, normalizeOffsets } from "@/lib/validations/category";
import {
  isRenewalAfterOldExpiry,
  itemFormSchema,
  renewItemSchema,
} from "@/lib/validations/item";
import { memberFormSchema } from "@/lib/validations/member";

const ownerId = "11111111-1111-4111-8111-111111111111";
const watcherId = "22222222-2222-4222-8222-222222222222";
const categoryId = "33333333-3333-4333-8333-333333333333";

describe("memberFormSchema", () => {
  it("normalizes Gmail and accepts E.164 WhatsApp numbers", () => {
    const parsed = memberFormSchema.parse({
      name: "  Asha  ",
      email: "  Asha@Gmail.COM ",
      whatsappNumber: "+919876543210",
      role: "member",
      hasAlertsEnabled: true,
      sendInvite: true,
    });
    expect(parsed).toEqual({
      name: "Asha",
      email: "asha@gmail.com",
      whatsappNumber: "+919876543210",
      role: "member",
      hasAlertsEnabled: true,
      sendInvite: true,
    });
  });

  it("rejects non-Gmail addresses", () => {
    const result = memberFormSchema.safeParse({
      name: "Asha",
      email: "asha@yahoo.com",
      whatsappNumber: "+919876543210",
      role: "member",
      hasAlertsEnabled: true,
      sendInvite: true,
    });
    expect(result.success).toBe(false);
  });

  it("rejects non-E.164 WhatsApp numbers", () => {
    const result = memberFormSchema.safeParse({
      name: "Asha",
      email: "asha@gmail.com",
      whatsappNumber: "9876543210",
      role: "member",
      hasAlertsEnabled: true,
      sendInvite: false,
    });
    expect(result.success).toBe(false);
  });

  it("requires email when sendInvite is true", () => {
    const result = memberFormSchema.safeParse({
      name: "Asha",
      email: "",
      whatsappNumber: "+919876543210",
      role: "member",
      hasAlertsEnabled: true,
      sendInvite: true,
    });
    expect(result.success).toBe(false);
  });
});

describe("categorySchema", () => {
  it("deduplicates and sorts offsets descending and defaults icon to null", () => {
    expect(normalizeOffsets("7, 30, 7, 1, 60")).toEqual([60, 30, 7, 1]);
    const parsed = categorySchema.parse({
      name: "  Passport ",
      defaultOffsets: "1, 7, 30, 90, 180",
    });
    expect(parsed).toEqual({
      name: "Passport",
      icon: null,
      defaultOffsets: [180, 90, 30, 7, 1],
    });
  });

  it("accepts valid icon keys and rejects unknown ones", () => {
    const parsed = categorySchema.parse({
      name: "Credit card",
      icon: "credit-card",
      defaultOffsets: [30, 7, 1],
    });
    expect(parsed.icon).toBe("credit-card");

    expect(
      categorySchema.safeParse({
        name: "Test",
        icon: "not-a-real-icon",
        defaultOffsets: [30],
      }).success
    ).toBe(false);
  });

  it("rejects empty or invalid offsets", () => {
    expect(
      categorySchema.safeParse({ name: "Test", defaultOffsets: "0, -5" })
        .success
    ).toBe(false);
    expect(
      categorySchema.safeParse({ name: "Test", defaultOffsets: "abc" }).success
    ).toBe(false);
  });
});

describe("itemFormSchema and renewItemSchema", () => {
  it("validates a complete item and deduplicates watchers", () => {
    const parsed = itemFormSchema.parse({
      title: "  Family Car Insurance ",
      ownerMemberId: ownerId,
      categoryId,
      idLast4: "98AB",
      issueDate: "2026-01-01",
      expiryDate: "2027-01-01",
      amount: "12,573.50",
      paymentFrequency: "yearly",
      offsetsOverride: "30, 7, 1",
      notes: "Comprehensive policy",
      watcherMemberIds: [watcherId, watcherId],
    });
    expect(parsed).toEqual({
      title: "Family Car Insurance",
      ownerMemberId: ownerId,
      categoryId,
      idLast4: "98AB",
      issueDate: "2026-01-01",
      lastPremiumDueDate: null,
      expiryDate: "2027-01-01",
      amount: 12573.5,
      paymentFrequency: "yearly",
      offsetsOverride: [30, 7, 1],
      notes: "Comprehensive policy",
      watcherMemberIds: [watcherId],
    });
  });

  it("defaults optional amount to null and paymentFrequency to one_time, rejecting invalid amounts", () => {
    const parsed = itemFormSchema.parse({
      title: "Driving licence",
      ownerMemberId: ownerId,
      categoryId: "",
      idLast4: "",
      issueDate: "",
      expiryDate: "2030-01-01",
      amount: "",
      offsetsOverride: "",
      notes: "",
    });
    expect(parsed.amount).toBeNull();
    expect(parsed.paymentFrequency).toBe("one_time");

    expect(
      itemFormSchema.safeParse({
        title: "LIC Policy",
        ownerMemberId: ownerId,
        categoryId: "",
        idLast4: "",
        issueDate: "",
        expiryDate: "2030-01-01",
        amount: "0",
        offsetsOverride: "",
        notes: "",
      }).success
    ).toBe(false);

    expect(
      itemFormSchema.safeParse({
        title: "LIC Policy",
        ownerMemberId: ownerId,
        categoryId: "",
        idLast4: "",
        issueDate: "",
        expiryDate: "2030-01-01",
        amount: "-500",
        offsetsOverride: "",
        notes: "",
      }).success
    ).toBe(false);

    expect(
      itemFormSchema.safeParse({
        title: "LIC Policy",
        ownerMemberId: ownerId,
        categoryId: "",
        idLast4: "",
        issueDate: "",
        expiryDate: "2030-01-01",
        amount: "abc",
        offsetsOverride: "",
        notes: "",
      }).success
    ).toBe(false);
  });

  it("rejects full ID numbers (>4 chars) and expiry before issue date", () => {
    expect(
      itemFormSchema.safeParse({
        title: "Passport",
        ownerMemberId: ownerId,
        idLast4: "12345",
        expiryDate: "2027-01-01",
      }).success
    ).toBe(false);

    expect(
      itemFormSchema.safeParse({
        title: "Passport",
        ownerMemberId: ownerId,
        issueDate: "2027-02-01",
        expiryDate: "2027-01-01",
      }).success
    ).toBe(false);
  });

  it("validates LIC lastPremiumDueDate between issueDate and maturity date (expiryDate)", () => {
    const valid = itemFormSchema.parse({
      title: "LIC Policy",
      ownerMemberId: ownerId,
      categoryId: "",
      idLast4: "",
      issueDate: "01-01-2020",
      lastPremiumDueDate: "01-01-2035",
      expiryDate: "01-01-2040",
      amount: "12000",
      paymentFrequency: "yearly",
      offsetsOverride: "",
      notes: "",
    });
    expect(valid.lastPremiumDueDate).toBe("2035-01-01");
    expect(valid.expiryDate).toBe("2040-01-01");

    // Equal to maturity date is allowed
    expect(
      itemFormSchema.safeParse({
        title: "LIC Policy",
        ownerMemberId: ownerId,
        categoryId: "",
        idLast4: "",
        issueDate: "2020-01-01",
        lastPremiumDueDate: "2040-01-01",
        expiryDate: "2040-01-01",
        offsetsOverride: "",
        notes: "",
      }).success
    ).toBe(true);

    // After maturity date is rejected
    expect(
      itemFormSchema.safeParse({
        title: "LIC Policy",
        ownerMemberId: ownerId,
        categoryId: "",
        idLast4: "",
        issueDate: "2020-01-01",
        lastPremiumDueDate: "2041-01-01",
        expiryDate: "2040-01-01",
        offsetsOverride: "",
        notes: "",
      }).success
    ).toBe(false);

    // Before issue date is rejected
    expect(
      itemFormSchema.safeParse({
        title: "LIC Policy",
        ownerMemberId: ownerId,
        categoryId: "",
        idLast4: "",
        issueDate: "2020-01-01",
        lastPremiumDueDate: "2019-12-31",
        expiryDate: "2040-01-01",
        offsetsOverride: "",
        notes: "",
      }).success
    ).toBe(false);
  });

  it("validates renewal dates strictly after old expiry", () => {
    expect(
      renewItemSchema.safeParse({
        itemId: ownerId,
        newExpiry: "2028-01-01",
      }).success
    ).toBe(true);
    expect(isRenewalAfterOldExpiry("2027-01-01", "2028-01-01")).toBe(true);
    expect(isRenewalAfterOldExpiry("2027-01-01", "2027-01-01")).toBe(false);
    expect(isRenewalAfterOldExpiry("2027-01-01", "2026-12-31")).toBe(false);
  });

  it("formats and parses DD-MM-YYYY dates consistently and normalizes form inputs", () => {
    expect(formatDisplayDate("2026-07-01")).toBe("01-07-2026");
    expect(parseDisplayDateToIso("01-07-2026")).toBe("2026-07-01");
    expect(parseDisplayDateToIso("31-02-2026")).toBeNull();
    expect(normalizeDateInputToIso("14-12-2030")).toBe("2030-12-14");
    expect(normalizeDateInputToIso("2030-12-14")).toBe("2030-12-14");

    const parsed = itemFormSchema.parse({
      title: "Passport",
      ownerMemberId: ownerId,
      categoryId: "",
      idLast4: "",
      issueDate: "05-03-2024",
      expiryDate: "04-03-2034",
      offsetsOverride: "",
      notes: "",
    });
    expect(parsed.issueDate).toBe("2024-03-05");
    expect(parsed.expiryDate).toBe("2034-03-04");

    expect(
      itemFormSchema.safeParse({
        title: "Passport",
        ownerMemberId: ownerId,
        expiryDate: "31-02-2034",
      }).success
    ).toBe(false);
  });
});
