const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Parse `YYYY-MM-DD` strictly, rejecting invalid calendar dates like `2026-02-30`. */
export function parseIsoDateParts(
  value: string
): { year: number; month: number; day: number } | null {
  const match = ISO_DATE_RE.exec(value);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));

  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

/** Return true if `value` is a valid `YYYY-MM-DD` calendar date. */
export function isValidIsoDate(value: string): boolean {
  return parseIsoDateParts(value) !== null;
}

/** Format `now` as `YYYY-MM-DD` in the given IANA time zone (defaults to `Asia/Kolkata`). */
export function getTodayInTimeZone(
  timeZone = "Asia/Kolkata",
  now: Date = new Date()
): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Compute whole-day difference (`targetDate - baseDate`) between two `YYYY-MM-DD` dates. */
export function diffDays(targetDate: string, baseDate: string): number {
  const target = parseIsoDateParts(targetDate);
  const base = parseIsoDateParts(baseDate);
  if (!target || !base) {
    throw new Error(
      `Invalid ISO date passed to diffDays: ${targetDate}, ${baseDate}`
    );
  }

  const msPerDay = 86_400_000;
  const targetUtc = Date.UTC(target.year, target.month - 1, target.day);
  const baseUtc = Date.UTC(base.year, base.month - 1, base.day);
  return Math.round((targetUtc - baseUtc) / msPerDay);
}
