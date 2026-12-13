import { describe, expect, it } from "vitest";
import { buildAdminMemberSeed, SEED_CATEGORIES } from "@/db/seed-data";

describe("seed data", () => {
  it("contains the 6 default categories with expected offsets", () => {
    expect(SEED_CATEGORIES).toHaveLength(6);
    expect(
      SEED_CATEGORIES.find((c) => c.name === "Passport")?.defaultOffsets
    ).toEqual([180, 90, 30, 7, 1]);
    expect(
      SEED_CATEGORIES.find((c) => c.name === "PUC certificate")?.defaultOffsets
    ).toEqual([15, 7, 1]);
    for (const category of SEED_CATEGORIES) {
      expect(category.defaultOffsets.length).toBeGreaterThan(0);
    }
  });

  it("normalizes admin email and trims name", () => {
    expect(
      buildAdminMemberSeed({
        email: "  Admin@Example.COM ",
        name: "  Family Admin  ",
      })
    ).toEqual({
      email: "admin@example.com",
      name: "Family Admin",
      role: "admin",
      hasAlertsEnabled: true,
    });
  });
});
