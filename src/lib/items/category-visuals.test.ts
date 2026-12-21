import { describe, expect, it } from "vitest";
import { CreditCardIcon, BookOpenIcon } from "lucide-react";
import {
  CATEGORY_ICON_KEYS,
  CATEGORY_ICON_OPTIONS,
  getCategoryVisual,
  isCategoryIconKey,
} from "./category-visuals";

describe("category visuals and icon registry", () => {
  it("defines unique keys matching CATEGORY_ICON_OPTIONS", () => {
    expect(new Set(CATEGORY_ICON_KEYS).size).toBe(CATEGORY_ICON_KEYS.length);
    expect(CATEGORY_ICON_OPTIONS.map((opt) => opt.key)).toEqual([
      ...CATEGORY_ICON_KEYS,
    ]);
    expect(isCategoryIconKey("credit-card")).toBe(true);
    expect(isCategoryIconKey("unknown-icon")).toBe(false);
    expect(isCategoryIconKey(null)).toBe(false);
  });

  it("overrides icon when a valid iconKey is provided while keeping category colors", () => {
    const defaultVisual = getCategoryVisual("Passport");
    const customVisual = getCategoryVisual("Passport", "credit-card");

    expect(defaultVisual.icon).toBe(BookOpenIcon);
    expect(customVisual.icon).toBe(CreditCardIcon);
    expect(customVisual.tileClass).toBe(defaultVisual.tileClass);
    expect(customVisual.badgeClass).toBe(defaultVisual.badgeClass);
  });

  it("falls back to default preset icon when iconKey is null or unknown", () => {
    const defaultVisual = getCategoryVisual("Passport");
    expect(getCategoryVisual("Passport", null).icon).toBe(defaultVisual.icon);
    expect(getCategoryVisual("Passport", "invalid-key").icon).toBe(
      defaultVisual.icon
    );
  });

  it("does not match Card categories to the Car preset and assigns distinct fallback colors", () => {
    const vehicleVisual = getCategoryVisual("Vehicle insurance");
    const creditCardVisual = getCategoryVisual("Credit Card", "credit-card");
    const debitCardVisual = getCategoryVisual("Debit Card", "credit-card");

    expect(creditCardVisual.tileClass).not.toBe(vehicleVisual.tileClass);
    expect(debitCardVisual.tileClass).not.toBe(vehicleVisual.tileClass);
    expect(creditCardVisual.tileClass).not.toBe(debitCardVisual.tileClass);
    expect(getCategoryVisual("credit card").tileClass).toBe(
      creditCardVisual.tileClass
    );
  });
});
