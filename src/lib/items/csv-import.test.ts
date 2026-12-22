import { describe, expect, it } from "vitest";
import {
  buildCsvTemplate,
  CSV_MAX_ROWS,
  hasLongDigitSequence,
  maskLongIdValue,
  normalizeCsvDate,
  parseCsv,
  parseCsvPaymentFrequency,
  validateCsvImport,
} from "./csv-import";

const MEMBERS = [
  { id: "11111111-1111-4111-8111-111111111111", name: "Dhruv" },
  { id: "22222222-2222-4222-8222-222222222222", name: "Priya" },
];

const CATEGORIES = [
  {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    name: "Passport",
    defaultOffsets: [180, 90, 30, 7, 1],
  },
  {
    id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    name: "Driving Licence",
    defaultOffsets: [60, 30, 15, 7, 1],
  },
  {
    id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    name: "LIC",
    defaultOffsets: [60, 30, 15, 7, 1],
  },
];

describe("parseCsv", () => {
  it("strips UTF-8 BOM and parses quoted fields with commas, escaped quotes, and newlines", () => {
    const csv =
      '\uFEFFowner,notes\r\nDhruv,"Line 1, ""quoted""\nLine 2"\r\nPriya,Plain\n';
    const result = parseCsv(csv);
    expect(result.error).toBeNull();
    expect(result.rows).toEqual([
      ["owner", "notes"],
      ["Dhruv", 'Line 1, "quoted"\nLine 2'],
      ["Priya", "Plain"],
    ]);
  });

  it("reports an error on unclosed quoted fields", () => {
    const result = parseCsv('owner,notes\nDhruv,"unclosed');
    expect(result.error).toMatch(/Unclosed quoted value/i);
  });

  it("reports an error on unexpected mid-field quote", () => {
    const result = parseCsv('owner,notes\nDhruv,bad"quote');
    expect(result.error).toMatch(/Unexpected quote/i);
  });
});

describe("normalizeCsvDate", () => {
  it("accepts DD-MM-YYYY, DD/MM/YYYY, and YYYY-MM-DD", () => {
    expect(normalizeCsvDate("15-04-2030")).toBe("2030-04-15");
    expect(normalizeCsvDate("15/04/2030")).toBe("2030-04-15");
    expect(normalizeCsvDate("2030-04-15")).toBe("2030-04-15");
  });

  it("rejects invalid calendar dates and ambiguous single-digit slash dates", () => {
    expect(normalizeCsvDate("29/02/2025")).toBeNull();
    expect(normalizeCsvDate("32-01-2026")).toBeNull();
    expect(normalizeCsvDate("3/5/2026")).toBeNull();
    expect(normalizeCsvDate("15 Apr 2030")).toBeNull();
  });
});

describe("parseCsvPaymentFrequency", () => {
  it("normalizes known aliases and defaults empty string to one_time", () => {
    expect(parseCsvPaymentFrequency("")).toBe("one_time");
    expect(parseCsvPaymentFrequency("Annual")).toBe("yearly");
    expect(parseCsvPaymentFrequency("half-yearly")).toBe("half_yearly");
    expect(parseCsvPaymentFrequency("Quarterly")).toBe("quarterly");
    expect(parseCsvPaymentFrequency("monthly")).toBe("monthly");
    expect(parseCsvPaymentFrequency("weekly")).toBeNull();
  });
});

describe("privacy helpers", () => {
  it("detects long digit sequences without exposing digits", () => {
    expect(hasLongDigitSequence("Call branch tomorrow")).toBe(false);
    expect(hasLongDigitSequence("Ref 1234 5678 9012")).toBe(true);
    expect(hasLongDigitSequence("Card 4111-1111-1111-1111")).toBe(true);
    expect(hasLongDigitSequence("Policy 1234567890123")).toBe(true);
  });

  it("masks long ID values up to 10 bullets", () => {
    expect(maskLongIdValue("12345678")).toBe("••••••••");
    expect(maskLongIdValue("1234567890123456")).toBe("••••••••••");
  });
});

describe("buildCsvTemplate", () => {
  it("generates a sample CSV that validates cleanly against current members and categories", () => {
    const template = buildCsvTemplate({
      members: MEMBERS,
      categories: CATEGORIES,
    });
    const result = validateCsvImport(template, {
      members: MEMBERS,
      categories: CATEGORIES,
      existingItems: [],
    });

    expect(result.ok).toBe(true);
    expect(result.fileError).toBeNull();
    expect(result.summary.totalRows).toBe(3);
    expect(result.summary.validCount).toBe(3);
    expect(result.summary.errorCount).toBe(0);
    // Row 2 leaves title blank so it auto-builds via buildItemTitle
    expect(result.rows[0].payload?.title).toBe("Dhruv · Passport · ••1234");
  });
});

describe("validateCsvImport", () => {
  it("rejects files missing required headers or exceeding max rows", () => {
    const missing = validateCsvImport("owner,title\nDhruv,Test", {
      members: MEMBERS,
      categories: CATEGORIES,
      existingItems: [],
    });
    expect(missing.ok).toBe(false);
    expect(missing.fileError).toMatch(/expiry_date/);

    const tooManyLines = [
      "owner,title,expiry_date",
      ...Array.from(
        { length: CSV_MAX_ROWS + 1 },
        (_, i) => `Dhruv,Item ${i + 1},10-10-2030`
      ),
    ].join("\n");
    const overflow = validateCsvImport(tooManyLines, {
      members: MEMBERS,
      categories: CATEGORIES,
      existingItems: [],
    });
    expect(overflow.ok).toBe(false);
    expect(overflow.fileError).toMatch(/Too many rows/i);
  });

  it("enforces privacy rules, strict matching, LIC scoping, watchers, and duplicate detection", () => {
    const csv = [
      "owner,category,title,id_last4,issue_date,expiry_date,amount,payment_frequency,last_premium_due_date,offsets_override,watchers,notes,extra_col",
      // Row 2: matches existing item -> duplicate
      "dhruv,passport,Dhruv · Passport · ••1234,1234,01-01-2020,14/04/2030,,,,,,,ignored",
      // Row 3: valid LIC row with comma-formatted amount and semicolon watchers
      'Priya,lic,Priya Jeevan,9988,10-08-2018,10-08-2038,"24,500",annual,10-08-2033,"60,30,7",Dhruv;Priya,Policy note,',
      // Row 4: valid non-LIC row with LIC fields (ignored with warning) + long digit sequence warning in notes
      "Priya,Passport,,4321,,10-10-2030,5000,yearly,,,,Do not put 1234 5678 9012,",
      // Row 5: duplicate of Row 3 in the same CSV
      "Priya,LIC,priya jeevan,9988,10-08-2018,10-08-2038,24500,yearly,10-08-2033,,,,",
      // Row 6: full ID in id_last4 rejected and masked without leaking digits
      "Dhruv,Passport,Bad ID,4111222233334444,,10-10-2030,,,,,,,",
      // Row 7: blank title + blank category -> error
      "Dhruv,,,,,10-10-2030,,,,,,,",
      // Row 8: unknown owner, unknown category, unknown watcher -> errors
      "Ghost,SpaceCard,Rocket,,,10-10-2030,,,,,Alien,,",
      // Row 9: blank row preserved for row numbering check
      ",,,,,,,,,,,,",
      // Row 10: valid uncategorized item with explicit title and LIC fields warned
      "Dhruv,,Gym Membership,,,2030-12-31,1200,,,,,,",
    ].join("\n");

    const result = validateCsvImport(csv, {
      members: MEMBERS,
      categories: CATEGORIES,
      existingItems: [
        {
          ownerMemberId: MEMBERS[0].id,
          title: "Dhruv · Passport · ••1234",
          expiryDate: "2030-04-14",
        },
      ],
    });

    expect(result.ok).toBe(true);
    expect(result.unknownHeaders).toEqual(["extra_col"]);
    expect(result.summary).toEqual({
      totalRows: 8,
      validCount: 3,
      duplicateCount: 2,
      errorCount: 3,
      warningCount: 2,
    });

    const row2 = result.rows.find((r) => r.rowNumber === 2)!;
    expect(row2.status).toBe("duplicate");
    expect(row2.selectedByDefault).toBe(false);
    expect(row2.duplicateReason).toMatch(/existing item/i);

    const row3 = result.rows.find((r) => r.rowNumber === 3)!;
    expect(row3.status).toBe("valid");
    expect(row3.selectedByDefault).toBe(true);
    expect(row3.payload?.amount).toBe("24500");
    expect(row3.payload?.paymentFrequency).toBe("yearly");
    expect(row3.payload?.lastPremiumDueDate).toBe("2033-08-10");
    expect(row3.payload?.watcherMemberIds).toEqual([
      MEMBERS[0].id,
      MEMBERS[1].id,
    ]);

    const row4 = result.rows.find((r) => r.rowNumber === 4)!;
    expect(row4.status).toBe("valid");
    expect(row4.payload?.title).toBe("Priya · Passport · ••4321");
    expect(row4.payload?.amount).toBe("");
    expect(row4.payload?.paymentFrequency).toBe("one_time");
    expect(row4.warnings).toEqual([
      "LIC-only fields ignored for non-LIC category.",
      "Notes appear to contain a long number (12+ digits). Avoid storing full ID or card numbers.",
    ]);

    const row5 = result.rows.find((r) => r.rowNumber === 5)!;
    expect(row5.status).toBe("duplicate");
    expect(row5.duplicateReason).toMatch(/row 3/i);

    const row6 = result.rows.find((r) => r.rowNumber === 6)!;
    expect(row6.status).toBe("error");
    expect(row6.preview.idLast4).not.toContain("4111");
    expect(row6.errors.join(" ")).not.toContain("4111");
    expect(row6.errors[0]).toMatch(/Never upload full ID numbers/i);

    const row7 = result.rows.find((r) => r.rowNumber === 7)!;
    expect(row7.status).toBe("error");
    expect(row7.errors[0]).toMatch(/Title is required when category is blank/i);

    const row8 = result.rows.find((r) => r.rowNumber === 8)!;
    expect(row8.status).toBe("error");
    expect(row8.errors).toEqual(
      expect.arrayContaining([
        'Unknown owner "Ghost".',
        'Unknown category "SpaceCard".',
        "Unknown watcher(s): Alien.",
      ])
    );

    const row10 = result.rows.find((r) => r.rowNumber === 10)!;
    expect(row10.status).toBe("valid");
    expect(row10.payload?.categoryId).toBe("");
    expect(row10.payload?.amount).toBe("");
    expect(row10.warnings).toContain(
      "LIC-only fields ignored for non-LIC category."
    );
  });

  it("rejects LIC last_premium_due_date outside issue and maturity bounds", () => {
    const csv = [
      "owner,category,title,issue_date,expiry_date,last_premium_due_date",
      "Dhruv,LIC,LIC Policy,01-01-2020,01-01-2030,01-01-2035",
    ].join("\n");

    const result = validateCsvImport(csv, {
      members: MEMBERS,
      categories: CATEGORIES,
      existingItems: [],
    });

    expect(result.rows[0].status).toBe("error");
    expect(result.rows[0].errors).toContain(
      "Last premium due date must be on or before the maturity date"
    );
  });
});
