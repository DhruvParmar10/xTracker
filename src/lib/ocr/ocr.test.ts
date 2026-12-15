import { describe, expect, it } from "vitest";
import type { CategoryOption, MemberOption } from "@/lib/items/queries";
import { extractDatesFromText } from "./dates";
import { parseOcrText } from "./index";
import { matchMemberByName } from "./match-member";

const MEMBERS: MemberOption[] = [
  { id: "m-dhruv", name: "Dhruv Parmar" },
  { id: "m-riya", name: "Riya Parmar" },
  { id: "m-amit", name: "Amit Patel" },
];

const CATEGORIES: CategoryOption[] = [
  { id: "c-passport", name: "Passport", defaultOffsets: [180, 90, 30, 7, 1] },
  {
    id: "c-dl",
    name: "Driving licence",
    defaultOffsets: [60, 30, 15, 7, 1],
  },
  { id: "c-other", name: "Other", defaultOffsets: [60, 30, 15, 7, 1] },
];

const BASE_CONTEXT = {
  members: MEMBERS,
  categories: CATEGORIES,
  defaultOwnerMemberId: "m-amit",
  confidence: 88,
};

describe("extractDatesFromText", () => {
  it("parses DD-MM-YYYY, DD/MM/YYYY, YYYY-MM-DD, and named-month dates while rejecting invalid dates", () => {
    const text = [
      "DOI: 05-06-2019",
      "Valid Till: 14/12/2035",
      "ISO: 2029-01-20",
      "Issued: 14 Dec 2026",
      "Bad: 31-02-2030",
    ].join("\n");

    const matches = extractDatesFromText(text);
    expect(matches.map((m) => m.isoDate)).toEqual([
      "2019-06-05",
      "2035-12-14",
      "2029-01-20",
      "2026-12-14",
    ]);
  });
});

describe("matchMemberByName", () => {
  it("matches exact, reordered, and middle-initial names without matching ambiguous surnames", () => {
    expect(matchMemberByName("DHRUV PARMAR", MEMBERS)?.id).toBe("m-dhruv");
    expect(matchMemberByName("PARMAR DHRUV J", MEMBERS)?.id).toBe("m-dhruv");
    expect(matchMemberByName("Riya Parmar", MEMBERS)?.id).toBe("m-riya");
    expect(matchMemberByName("Parmar", MEMBERS)).toBeNull();
    expect(matchMemberByName("Unknown Person", MEMBERS)).toBeNull();
  });
});

describe("parseOcrText (driving_licence)", () => {
  it("extracts Sarathi smart card fields, prefers NT validity over TR, excludes DOB, and keeps only idLast4", () => {
    const sample = [
      "INDIAN UNION DRIVING LICENCE",
      "DL No. GJ01 20190045821",
      "Name : DHRUV J PARMAR",
      "S/D/W of : J B PARMAR",
      "DOB: 18-07-1995   DOI: 12-04-2019",
      "Valid Till (NT): 11-04-2039   Valid Till (TR): 11-04-2024",
    ].join("\n");

    const parsed = parseOcrText("driving_licence", sample, BASE_CONTEXT);

    expect(parsed.categoryId).toBe("c-dl");
    expect(parsed.matchedMemberId).toBe("m-dhruv");
    expect(parsed.title).toBe("Dhruv Parmar · Driving licence · ••5821");
    expect(parsed.issueDate).toBe("2019-04-12");
    expect(parsed.expiryDate).toBe("2039-04-11");
    expect(parsed.idLast4).toBe("5821");
    expect(parsed.alternateExpiryDates).toEqual([
      { date: "2024-04-11", label: "Validity (TR)" },
    ]);
    expect(parsed.warnings).toEqual([]);
  });

  it("handles columnar headers and ignores guardian names", () => {
    const sample = [
      "MAHARASHTRA STATE MOTOR DRIVING LICENCE",
      "D.L. No: MH12-20180009142",
      "Father's Name: RAJESH PATEL",
      "Name",
      "AMIT PATEL",
      "Issue Date    Validity (NT)    Validity (TR)",
      "03/08/2018    02/08/2038       02/08/2023",
      "DOB 21/05/1990",
    ].join("\n");

    const parsed = parseOcrText("driving_licence", sample, BASE_CONTEXT);

    expect(parsed.matchedMemberId).toBe("m-amit");
    expect(parsed.title).toBe("Amit Patel · Driving licence · ••9142");
    expect(parsed.issueDate).toBe("2018-08-03");
    expect(parsed.expiryDate).toBe("2038-08-02");
    expect(parsed.idLast4).toBe("9142");
    expect(parsed.alternateExpiryDates).toEqual([
      { date: "2023-08-02", label: "Validity (TR)" },
    ]);
  });

  it("handles NT/TR two-date validity rows across merged front and back OCR text", () => {
    const frontText = [
      "DRIVING LICENCE",
      "DL14 20200017739",
      "Name: RIYA PARMAR",
      "Date of Birth: 09-11-1998",
    ].join("\n");
    const backText = [
      "Validity",
      "NT 15-01-2020 14-01-2040",
      "TR 15-01-2020 14-01-2025",
    ].join("\n");

    const parsed = parseOcrText(
      "driving_licence",
      `${frontText}\n${backText}`,
      BASE_CONTEXT
    );

    expect(parsed.matchedMemberId).toBe("m-riya");
    expect(parsed.issueDate).toBe("2020-01-15");
    expect(parsed.expiryDate).toBe("2040-01-14");
    expect(parsed.idLast4).toBe("7739");
    expect(parsed.alternateExpiryDates).toEqual([
      { date: "2025-01-14", label: "Validity (TR)" },
    ]);
  });

  it("falls back to TR validity when NT is absent", () => {
    const sample = [
      "DL No: KA03 20210004321",
      "Valid Till (TR): 30-09-2027",
    ].join("\n");

    const parsed = parseOcrText("driving_licence", sample, BASE_CONTEXT);

    expect(parsed.expiryDate).toBe("2027-09-30");
    expect(parsed.idLast4).toBe("4321");
    expect(parsed.matchedMemberId).toBeNull();
    expect(parsed.title).toBe("Driving licence · ••4321");
  });

  it("falls back to unlabeled dates while filtering probable DOB", () => {
    const sample = [
      "DL No KA0120170001122",
      "12-03-1991",
      "10-06-2017",
      "09-06-2037",
    ].join("\n");

    const parsed = parseOcrText("driving_licence", sample, BASE_CONTEXT);

    expect(parsed.issueDate).toBe("2017-06-10");
    expect(parsed.expiryDate).toBe("2037-06-09");
    expect(parsed.idLast4).toBe("1122");
  });

  it("adds helpful warnings when expiry, idLast4, or confidence are missing/low", () => {
    const parsed = parseOcrText("driving_licence", "Blurry text", {
      ...BASE_CONTEXT,
      confidence: 35,
    });

    expect(parsed.expiryDate).toBeNull();
    expect(parsed.idLast4).toBeNull();
    expect(parsed.warnings).toHaveLength(3);
  });
});

describe("parseOcrText (generic)", () => {
  it("extracts labeled dates, reference idLast4, and matched member", () => {
    const sample = [
      "Policy Number: POL-2025-998812",
      "Holder Name: Dhruv Parmar",
      "Valid From: 01-04-2025",
      "Expiry Date: 31-03-2026",
    ].join("\n");

    const parsed = parseOcrText("generic", sample, BASE_CONTEXT);

    expect(parsed.matchedMemberId).toBe("m-dhruv");
    expect(parsed.title).toBe("Dhruv Parmar · Document · ••8812");
    expect(parsed.issueDate).toBe("2025-04-01");
    expect(parsed.expiryDate).toBe("2026-03-31");
    expect(parsed.idLast4).toBe("8812");
  });
});

describe("parseOcrText (passport)", () => {
  it("extracts Indian passport bio page + ICAO MRZ fields, excludes DOB, and matches member & Passport category", () => {
    const sample = [
      "REPUBLIC OF INDIA",
      "Passport No: Z4821930",
      "Surname",
      "PARMAR",
      "Given Name(s)",
      "DHRUV",
      "Date of Birth: 18/07/1995",
      "Date of Issue: 12/08/2024   Date of Expiry: 11/08/2034",
      "P<INDPARMAR<<DHRUV<<<<<<<<<<<<<<<<<<<<<<<<<<",
      "Z4821930<5IND9507184M3408112<<<<<<<<<<<<<<<06",
    ].join("\n");

    const parsed = parseOcrText("passport", sample, BASE_CONTEXT);

    expect(parsed.categoryId).toBe("c-passport");
    expect(parsed.matchedMemberId).toBe("m-dhruv");
    expect(parsed.title).toBe("Dhruv Parmar · Passport · ••1930");
    expect(parsed.issueDate).toBe("2024-08-12");
    expect(parsed.expiryDate).toBe("2034-08-11");
    expect(parsed.idLast4).toBe("1930");
    expect(parsed.alternateExpiryDates).toEqual([]);
    expect(parsed.warnings).toEqual([]);
  });

  it("parses MRZ even with extra spaces and O/0 digit confusions", () => {
    const sample = [
      "P<IND PARMAR<<RIYA<<<<<<<<<<<<<<<<<<<<<<<",
      "U9145520<1 IND 9811092 F 35O1148 <<<<<<<<<<<<<<02",
    ].join("\n");

    const parsed = parseOcrText("passport", sample, BASE_CONTEXT);

    expect(parsed.categoryId).toBe("c-passport");
    expect(parsed.matchedMemberId).toBe("m-riya");
    expect(parsed.title).toBe("Riya Parmar · Passport · ••5520");
    expect(parsed.expiryDate).toBe("2035-01-14");
    expect(parsed.idLast4).toBe("5520");
  });

  it("handles VIZ-only passports with columnar headers and ignores guardian names", () => {
    const sample = [
      "Passport No. K1238844",
      "Name: AMIT PATEL",
      "Father's Name: SURESH PATEL",
      "Date of Birth",
      "21/05/1990",
      "Date of Issue    Date of Expiry",
      "05/03/2023       04/03/2033",
    ].join("\n");

    const parsed = parseOcrText("passport", sample, BASE_CONTEXT);

    expect(parsed.matchedMemberId).toBe("m-amit");
    expect(parsed.title).toBe("Amit Patel · Passport · ••8844");
    expect(parsed.issueDate).toBe("2023-03-05");
    expect(parsed.expiryDate).toBe("2033-03-04");
    expect(parsed.idLast4).toBe("8844");
  });

  it("surfaces visual expiry as an alternate chip if it differs from MRZ expiry", () => {
    const sample = [
      "Date of Expiry: 11/08/2035",
      "P<INDPARMAR<<DHRUV<<<<<<<<<<<<<<<<<<<<<<<<<<",
      "Z4821930<5IND9507184M3408112<<<<<<<<<<<<<<<06",
    ].join("\n");

    const parsed = parseOcrText("passport", sample, BASE_CONTEXT);

    expect(parsed.expiryDate).toBe("2034-08-11");
    expect(parsed.alternateExpiryDates).toEqual([
      { date: "2035-08-11", label: "Visual expiry" },
    ]);
  });

  it("warns when passport expiry or number cannot be detected", () => {
    const parsed = parseOcrText("passport", "Unreadable page", {
      ...BASE_CONTEXT,
      confidence: 42,
    });

    expect(parsed.expiryDate).toBeNull();
    expect(parsed.idLast4).toBeNull();
    expect(parsed.warnings).toHaveLength(3);
  });
});

describe("parseOcrText (payment_card)", () => {
  it("extracts HDFC Visa credit card MM/YY dates, masks full PAN in rawText, and matches member", () => {
    const sample = [
      "HDFC BANK",
      "Regalia Gold Credit",
      "4532 8910 2345 4242",
      "VALID FROM 08/24   VALID THRU 08/29",
      "DHRUV PARMAR",
      "VISA",
    ].join("\n");

    const parsed = parseOcrText("payment_card", sample, BASE_CONTEXT);

    expect(parsed.categoryId).toBe("c-other");
    expect(parsed.matchedMemberId).toBe("m-dhruv");
    expect(parsed.title).toBe("Dhruv Parmar · HDFC Visa Credit card · ••4242");
    expect(parsed.issueDate).toBe("2024-08-01");
    expect(parsed.expiryDate).toBe("2029-08-31");
    expect(parsed.idLast4).toBe("4242");
    expect(parsed.rawText).not.toContain("4532 8910 2345 4242");
    expect(parsed.rawText).toContain("•••• •••• •••• 4242");
    expect(parsed.warnings).toEqual([]);
  });

  it("handles leap-year February MM/YY expiry and prefers custom Card category when configured", () => {
    const categoriesWithCard: CategoryOption[] = [
      ...CATEGORIES,
      { id: "c-card", name: "Credit cards", defaultOffsets: [30, 15, 7, 1] },
    ];
    const sample = [
      "ICICI BANK DEBIT",
      "XXXX XXXX XXXX 9876",
      "VALID THRU 02/28",
      "RIYA PARMAR",
      "RuPay",
    ].join("\n");

    const parsed = parseOcrText("payment_card", sample, {
      ...BASE_CONTEXT,
      categories: categoriesWithCard,
    });

    expect(parsed.categoryId).toBe("c-card");
    expect(parsed.matchedMemberId).toBe("m-riya");
    expect(parsed.title).toBe("Riya Parmar · ICICI RuPay Debit card · ••9876");
    expect(parsed.expiryDate).toBe("2028-02-29");
    expect(parsed.idLast4).toBe("9876");
  });

  it("handles 15-digit Amex cards and excludes Member Since", () => {
    const sample = [
      "AMERICAN EXPRESS",
      "3782 822463 10005",
      "MEMBER SINCE 19",
      "VALID THRU 02/29",
      "AMIT PATEL",
    ].join("\n");

    const parsed = parseOcrText("payment_card", sample, BASE_CONTEXT);

    expect(parsed.matchedMemberId).toBe("m-amit");
    expect(parsed.title).toBe("Amit Patel · Amex Card · ••0005");
    expect(parsed.expiryDate).toBe("2029-02-28");
    expect(parsed.idLast4).toBe("0005");
    expect(parsed.rawText).not.toContain("3782 822463 10005");
    expect(parsed.rawText).toContain("•••• •••••• •0005");
  });

  it("warns when card expiry or last 4 cannot be detected", () => {
    const parsed = parseOcrText("payment_card", "Shiny hologram", {
      ...BASE_CONTEXT,
      confidence: 38,
    });

    expect(parsed.expiryDate).toBeNull();
    expect(parsed.idLast4).toBeNull();
    expect(parsed.warnings).toHaveLength(3);
  });
});
