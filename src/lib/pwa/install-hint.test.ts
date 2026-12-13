import { describe, expect, it } from "vitest";
import {
  isIosDevice,
  isSafariBrowser,
  shouldShowIosInstallHint,
} from "./install-hint";

const IPHONE_SAFARI_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1";
const IPAD_DESKTOP_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";

describe("iOS PWA install hint helpers", () => {
  it("detects iPhones and touch-enabled iPadOS devices", () => {
    expect(isIosDevice(IPHONE_SAFARI_UA, 5)).toBe(true);
    expect(isIosDevice(IPAD_DESKTOP_UA, 5)).toBe(true);
    expect(isIosDevice(IPAD_DESKTOP_UA, 0)).toBe(false);
    expect(
      isIosDevice(
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36",
        5
      )
    ).toBe(false);
  });

  it("identifies iOS Safari and excludes third-party iOS wrappers", () => {
    expect(isSafariBrowser(IPHONE_SAFARI_UA)).toBe(true);
    expect(isSafariBrowser(IPHONE_CHROME_UA)).toBe(false);
  });

  it("shows the install hint only on iOS Safari when not standalone or dismissed", () => {
    expect(
      shouldShowIosInstallHint({
        userAgent: IPHONE_SAFARI_UA,
        maxTouchPoints: 5,
        isStandalone: false,
        isDismissed: false,
      })
    ).toBe(true);

    expect(
      shouldShowIosInstallHint({
        userAgent: IPHONE_SAFARI_UA,
        maxTouchPoints: 5,
        isStandalone: true,
        isDismissed: false,
      })
    ).toBe(false);

    expect(
      shouldShowIosInstallHint({
        userAgent: IPHONE_SAFARI_UA,
        maxTouchPoints: 5,
        isStandalone: false,
        isDismissed: true,
      })
    ).toBe(false);

    expect(
      shouldShowIosInstallHint({
        userAgent: IPHONE_CHROME_UA,
        maxTouchPoints: 5,
        isStandalone: false,
        isDismissed: false,
      })
    ).toBe(false);
  });
});
