import { describe, expect, it } from "vitest";
import { buildItemTitle, stripIdSuffixForNotification } from "./title";

describe("buildItemTitle", () => {
  it("formats owner, type, and uppercase last-4 reference with middle dots", () => {
    expect(
      buildItemTitle({
        ownerName: "Dhruv Parmar",
        typeLabel: "Driving licence",
        idLast4: "58ab",
      })
    ).toBe("Dhruv Parmar · Driving licence · ••58AB");
  });

  it("omits missing segments cleanly", () => {
    expect(
      buildItemTitle({
        ownerName: "Riya",
        typeLabel: "Passport",
        idLast4: null,
      })
    ).toBe("Riya · Passport");

    expect(
      buildItemTitle({
        ownerName: null,
        typeLabel: "Driving licence",
        idLast4: "4321",
      })
    ).toBe("Driving licence · ••4321");
  });
});

describe("stripIdSuffixForNotification", () => {
  it("strips trailing reference suffixes for Rule 6 notification compliance", () => {
    expect(
      stripIdSuffixForNotification("Dhruv Parmar · Passport · ••1930")
    ).toBe("Dhruv Parmar · Passport");
    expect(stripIdSuffixForNotification("Asha Passport (••9981)")).toBe(
      "Asha Passport"
    );
    expect(stripIdSuffixForNotification("Car Insurance")).toBe("Car Insurance");
  });
});
