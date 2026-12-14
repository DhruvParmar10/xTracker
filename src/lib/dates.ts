const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DISPLAY_DATE_RE = /^(\d{2})-(\d{2})-(\d{4})$/;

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

/** Format an ISO `YYYY-MM-DD` date string as `DD-MM-YYYY` for display across the app. */
export function formatDisplayDate(value: string | null | undefined): string {
  if (!value) {
    return "";
  }
  const parts = parseIsoDateParts(value.trim());
  if (!parts) {
    return value;
  }
  const dd = String(parts.day).padStart(2, "0");
  const mm = String(parts.month).padStart(2, "0");
  const yyyy = String(parts.year).padStart(4, "0");
  return `${dd}-${mm}-${yyyy}`;
}

/** Parse a `DD-MM-YYYY` display date strictly into ISO `YYYY-MM-DD`, or null if invalid. */
export function parseDisplayDateToIso(value: string): string | null {
  const match = DISPLAY_DATE_RE.exec(value.trim());
  if (!match) {
    return null;
  }
  const iso = `${match[3]}-${match[2]}-${match[1]}`;
  return isValidIsoDate(iso) ? iso : null;
}

/** Normalize either `DD-MM-YYYY` or `YYYY-MM-DD` into canonical ISO `YYYY-MM-DD`, or null if invalid. */
export function normalizeDateInputToIso(value: string): string | null {
  const trimmed = value.trim();
  if (isValidIsoDate(trimmed)) {
    return trimmed;
  }
  return parseDisplayDateToIso(trimmed);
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
