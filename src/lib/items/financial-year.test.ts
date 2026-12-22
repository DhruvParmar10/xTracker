import { describe, expect, it } from "vitest";
import {
  buildFinancialYearMatrix,
  formatFinancialYearLabel,
  formatInr,
  getCompactCategoryLabel,
  getCurrentFinancialYearStart,
  getFyMonthSlots,
  getItemOccurrencesInFy,
  isLicCategoryName,
  stripOwnerPrefix,
} from "./financial-year";
import type { ItemListRecord, MemberOption } from "./queries";

function makeItem(overrides: Partial<ItemListRecord>): ItemListRecord {
  return {
    id: "item-1",
    title: "LIC Policy",
    ownerMemberId: "m-1",
    ownerName: "Dhruv",
    categoryId: "cat-lic",
    categoryName: "LIC",
    idLast4: "4821",
    issueDate: "2020-01-10",
    expiryDate: "2027-01-10",
    amount: null,
    paymentFrequency: "one_time",
    offsetsOverride: null,
    notes: null,
    watcherMemberIds: [],
    watcherNames: [],
    latestRenewal: null,
    renewalCount: 0,
    ...overrides,
  };
}

describe("financial-year helpers", () => {
  it("resolves Indian Financial Year start year correctly", () => {
    expect(getCurrentFinancialYearStart("2026-03-31")).toBe(2025);
    expect(getCurrentFinancialYearStart("2026-04-01")).toBe(2026);
    expect(getCurrentFinancialYearStart("2026-12-21")).toBe(2026);
    expect(getCurrentFinancialYearStart("2027-01-15")).toBe(2026);
    expect(getCurrentFinancialYearStart("2027-04-01")).toBe(2027);
  });

  it("formats FY labels and INR currency with Indian grouping", () => {
    expect(formatFinancialYearLabel(2026)).toBe("FY 2026–27");
    expect(formatFinancialYearLabel(2099)).toBe("FY 2099–00");
    expect(formatInr(49127)).toBe("₹49,127");
    expect(formatInr(635985)).toBe("₹6,35,985");
    expect(formatInr(12573.5)).toBe("₹12,573.50");
  });

  it("builds 12 month slots from April through March", () => {
    const slots = getFyMonthSlots(2026);
    expect(slots).toHaveLength(12);
    expect(slots[0]).toMatchObject({
      monthKey: "2026-04",
      shortLabel: "Apr",
      label: "April",
    });
    expect(slots[8]).toMatchObject({
      monthKey: "2026-12",
      shortLabel: "Dec",
      label: "December",
    });
    expect(slots[11]).toMatchObject({
      monthKey: "2027-03",
      shortLabel: "Mar",
      label: "March",
    });
  });

  it("projects one_time, yearly, half_yearly, quarterly, and monthly schedules", () => {
    const slots = getFyMonthSlots(2026);

    expect(
      getItemOccurrencesInFy(
        {
          expiryDate: "2027-03-22",
          issueDate: null,
          paymentFrequency: "one_time",
        },
        slots
      )
    ).toEqual([{ monthKey: "2027-03", isAnchorExpiry: true }]);

    // Far-future one-time item (like a 2044 driving licence) stays out of FY 2026-27
    expect(
      getItemOccurrencesInFy(
        {
          expiryDate: "2044-08-25",
          issueDate: "2024-08-25",
          paymentFrequency: "one_time",
        },
        slots
      )
    ).toEqual([]);

    expect(
      getItemOccurrencesInFy(
        {
          expiryDate: "2027-01-10",
          issueDate: "2020-01-10",
          paymentFrequency: "yearly",
        },
        slots
      )
    ).toEqual([{ monthKey: "2027-01", isAnchorExpiry: true }]);

    expect(
      getItemOccurrencesInFy(
        {
          expiryDate: "2027-01-15",
          issueDate: "2022-07-15",
          paymentFrequency: "half_yearly",
        },
        slots
      ).map((o) => o.monthKey)
    ).toEqual(["2026-07", "2027-01"]);

    // Stops after expiryDate: Dec 2026 anchor excludes Mar 2027
    expect(
      getItemOccurrencesInFy(
        {
          expiryDate: "2026-12-05",
          issueDate: "2023-01-01",
          paymentFrequency: "quarterly",
        },
        slots
      ).map((o) => o.monthKey)
    ).toEqual(["2026-06", "2026-09", "2026-12"]);

    // Yearly item ending 2028-01-15 appears in FY 2026-27 and FY 2027-28, NOT FY 2029-30
    expect(
      getItemOccurrencesInFy(
        {
          expiryDate: "2028-01-15",
          issueDate: null,
          paymentFrequency: "yearly",
        },
        getFyMonthSlots(2027)
      )
    ).toEqual([{ monthKey: "2028-01", isAnchorExpiry: true }]);
    expect(
      getItemOccurrencesInFy(
        {
          expiryDate: "2028-01-15",
          issueDate: null,
          paymentFrequency: "yearly",
        },
        getFyMonthSlots(2029)
      )
    ).toEqual([]);

    // Monthly item issued in Oct 2026 only projects Oct 2026 – Mar 2027
    expect(
      getItemOccurrencesInFy(
        {
          expiryDate: "2027-03-10",
          issueDate: "2026-10-01",
          paymentFrequency: "monthly",
        },
        slots
      )
    ).toHaveLength(6);
  });

  it("aggregates person rows, monthly column totals, and grand totals accurately", () => {
    const members: MemberOption[] = [
      { id: "m-2", name: "Kavita" },
      { id: "m-1", name: "Bhogilal" },
      { id: "m-3", name: "Aarav" },
    ];
    const items: ItemListRecord[] = [
      makeItem({
        id: "i-1",
        ownerMemberId: "m-1",
        ownerName: "Bhogilal",
        title: "LIC Policy 1",
        expiryDate: "2027-01-10",
        amount: 12000,
        paymentFrequency: "half_yearly",
      }),
      makeItem({
        id: "i-2",
        ownerMemberId: "m-1",
        ownerName: "Bhogilal",
        title: "Credit Card",
        categoryName: "Credit Card",
        expiryDate: "2027-03-22",
        amount: null,
        paymentFrequency: "one_time",
      }),
      makeItem({
        id: "i-3",
        ownerMemberId: "m-2",
        ownerName: "Kavita",
        title: "Health Insurance",
        categoryName: "Health insurance",
        expiryDate: "2026-12-25",
        amount: 15000,
        paymentFrequency: "yearly",
      }),
    ];

    const matrix = buildFinancialYearMatrix({
      items,
      members,
      fyStartYear: 2026,
      today: "2026-12-21",
    });

    expect(matrix.fyLabel).toBe("FY 2026–27");
    expect(matrix.grandTotalAmount).toBe(39000);
    expect(matrix.totalItemsInFy).toBe(3);
    expect(matrix.totalDueEvents).toBe(4);
    expect(matrix.urgentItemsInFy).toBe(2); // i-1 (Jan 10, 20d away) and i-3 (Dec 25, 4d away)

    // People with items due appear first, sorted alphabetically
    expect(matrix.people.map((p) => `${p.sr}:${p.memberName}`)).toEqual([
      "1:Bhogilal",
      "2:Kavita",
      "3:Aarav",
    ]);

    expect(matrix.people[0]?.rowTotalAmount).toBe(24000);
    expect(matrix.people[0]?.eventCount).toBe(3);
    expect(matrix.people[0]?.monthTotals["2026-07"]?.amount).toBe(12000);
    expect(matrix.people[0]?.monthTotals["2027-01"]?.amount).toBe(12000);
    expect(matrix.people[0]?.monthTotals["2027-03"]?.count).toBe(1);
    expect(matrix.people[0]?.monthTotals["2027-03"]?.amount).toBe(0);

    expect(matrix.monthColumnTotals["2026-12"]?.amount).toBe(15000);
    expect(matrix.monthColumnTotals["2027-01"]?.amount).toBe(12000);
    expect(matrix.monthColumnTotals["2026-07"]?.amount).toBe(12000);
    expect(matrix.monthColumnTotals["2027-03"]?.count).toBe(1);
  });

  it("matches LIC category names without false positives like Driving licence", () => {
    expect(isLicCategoryName("LIC")).toBe(true);
    expect(isLicCategoryName("lic policy")).toBe(true);
    expect(isLicCategoryName("  LIC  ")).toBe(true);
    expect(isLicCategoryName("Driving licence")).toBe(false);
    expect(isLicCategoryName("Health insurance")).toBe(false);
    expect(isLicCategoryName("Public policy")).toBe(false);
    expect(isLicCategoryName(null)).toBe(false);
  });

  it("strips redundant owner prefixes and returns compact labels for matrix cells", () => {
    expect(stripOwnerPrefix("Dhruv · Health insurance", "Dhruv")).toBe(
      "Health insurance"
    );
    expect(stripOwnerPrefix("Dhruv · Credit Card · ••4821", "Dhruv")).toBe(
      "Credit Card · ••4821"
    );
    expect(stripOwnerPrefix("Dhruv Parmar · ICICI · Debit card", "Dhruv")).toBe(
      "ICICI · Debit card"
    );
    expect(stripOwnerPrefix("Dhruv's Passport", "Dhruv")).toBe("Passport");
    expect(stripOwnerPrefix("SBI POLICY", "Jayprakash")).toBe("SBI POLICY");

    expect(getCompactCategoryLabel("Credit Card")).toBe("Credit");
    expect(getCompactCategoryLabel("Credit Card", "ICICI · Debit card")).toBe(
      "Debit"
    );
    expect(getCompactCategoryLabel("Debit Card")).toBe("Debit");
    expect(getCompactCategoryLabel("Driving licence")).toBe("DL");
    expect(getCompactCategoryLabel("Health insurance")).toBe("Health");
    expect(getCompactCategoryLabel("LIC Policy")).toBe("LIC");
    expect(getCompactCategoryLabel("PUC certificate")).toBe("PUC");
    expect(getCompactCategoryLabel("Passport")).toBe("Pass");
    expect(getCompactCategoryLabel(null, "SBI POLICY")).toBe("SBI");
  });

  it("splits LIC lastPremiumDueDate from maturity date (expiryDate) in FY projections", () => {
    const licItem = makeItem({
      id: "lic-split",
      title: "LIC Jeevan Anand",
      issueDate: "2020-01-10",
      lastPremiumDueDate: "2030-01-10",
      expiryDate: "2035-06-15",
      amount: 12000,
      paymentFrequency: "yearly",
    });

    // FY 2029-30: anchors to January (lastPremiumDueDate), NOT June (maturity)
    const lastPremiumMatrix = buildFinancialYearMatrix({
      items: [licItem],
      members: [{ id: "m-1", name: "Dhruv" }],
      fyStartYear: 2029,
      today: "2029-12-20",
    });
    expect(lastPremiumMatrix.grandTotalAmount).toBe(12000);
    expect(lastPremiumMatrix.people[0]?.monthTotals["2030-01"]?.amount).toBe(
      12000
    );
    expect(
      lastPremiumMatrix.people[0]?.monthTotals["2030-01"]?.entries[0]?.eventKind
    ).toBe("last_premium");
    expect(lastPremiumMatrix.people[0]?.monthTotals["2029-06"]?.count).toBe(0);

    // FY 2032-33: paid-up period between lastPremiumDueDate and maturity
    const paidUpMatrix = buildFinancialYearMatrix({
      items: [licItem],
      members: [{ id: "m-1", name: "Dhruv" }],
      fyStartYear: 2032,
      today: "2032-05-01",
    });
    expect(paidUpMatrix.grandTotalAmount).toBe(0);
    expect(paidUpMatrix.totalDueEvents).toBe(0);

    // FY 2035-36: maturity renders without adding a premium amount
    const maturityMatrix = buildFinancialYearMatrix({
      items: [licItem],
      members: [{ id: "m-1", name: "Dhruv" }],
      fyStartYear: 2035,
      today: "2035-06-01",
    });
    expect(maturityMatrix.grandTotalAmount).toBe(0);
    expect(maturityMatrix.totalDueEvents).toBe(1);
    expect(
      maturityMatrix.people[0]?.monthTotals["2035-06"]?.entries[0]
    ).toMatchObject({
      eventKind: "maturity",
      amount: null,
      expiryDate: "2035-06-15",
      band: "red",
    });
  });

  it("keeps premium amount when lastPremiumDueDate and maturity fall in the same month", () => {
    const sameMonthItem = makeItem({
      id: "lic-same-month",
      issueDate: "2020-01-05",
      lastPremiumDueDate: "2030-01-05",
      expiryDate: "2030-01-25",
      amount: 10000,
      paymentFrequency: "yearly",
    });

    const matrix = buildFinancialYearMatrix({
      items: [sameMonthItem],
      members: [{ id: "m-1", name: "Dhruv" }],
      fyStartYear: 2029,
      today: "2029-12-20",
    });
    expect(matrix.grandTotalAmount).toBe(10000);
    expect(matrix.people[0]?.monthTotals["2030-01"]?.entries[0]).toMatchObject({
      eventKind: "last_premium",
      amount: 10000,
      maturityDate: "2030-01-25",
    });
  });

  it("preserves explicit member sortOrder even when clear members precede active ones", () => {
    const members: MemberOption[] = [
      { id: "m-2", name: "Kavita", sortOrder: 1 },
      { id: "m-1", name: "Bhogilal", sortOrder: 2 },
      { id: "m-3", name: "Aarav", sortOrder: 3 },
    ];
    const items: ItemListRecord[] = [
      makeItem({
        id: "i-1",
        ownerMemberId: "m-1",
        ownerName: "Bhogilal",
        expiryDate: "2027-01-10",
        amount: 5000,
        paymentFrequency: "yearly",
      }),
    ];

    const matrix = buildFinancialYearMatrix({
      items,
      members,
      fyStartYear: 2026,
      today: "2026-12-22",
    });

    expect(matrix.people.map((p) => `${p.sr}:${p.memberName}`)).toEqual([
      "1:Kavita",
      "2:Bhogilal",
      "3:Aarav",
    ]);
  });
});
