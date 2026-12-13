import { diffDays } from "@/lib/dates";

export type ExpiryBand = "red" | "amber" | "green";

export type ExpiryStatus = {
  band: ExpiryBand;
  daysLeft: number;
  label: string;
};

/**
 * Classify an item's expiry urgency relative to `today` (`YYYY-MM-DD`):
 * - `red`: expired (`daysLeft < 0`) or under 30 days (`daysLeft < 30`)
 * - `amber`: 30 to 89 days (`daysLeft < 90`)
 * - `green`: 90 days or more (`daysLeft >= 90`)
 */
export function getExpiryStatus(
  expiryDate: string,
  today: string
): ExpiryStatus {
  const daysLeft = diffDays(expiryDate, today);

  if (daysLeft < 0) {
    return {
      band: "red",
      daysLeft,
      label: `Expired ${Math.abs(daysLeft)}d ago`,
    };
  }

  if (daysLeft === 0) {
    return {
      band: "red",
      daysLeft,
      label: "Expires today",
    };
  }

  if (daysLeft < 30) {
    return {
      band: "red",
      daysLeft,
      label: `${daysLeft}d left`,
    };
  }

  if (daysLeft < 90) {
    return {
      band: "amber",
      daysLeft,
      label: `${daysLeft}d left`,
    };
  }

  return {
    band: "green",
    daysLeft,
    label: `${daysLeft}d left`,
  };
}
