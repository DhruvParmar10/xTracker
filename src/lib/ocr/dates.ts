import { isValidIsoDate } from "@/lib/dates";

export type ExtractedDateMatch = {
  isoDate: string;
  rawMatch: string;
  lineIndex: number;
  columnIndex: number;
  lineText: string;
};

const MONTH_INDEX_BY_NAME: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function toValidIsoDate(
  year: number,
  month: number,
  day: number
): string | null {
  if (
    year < 1930 ||
    year > 2100 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  const iso = `${String(year).padStart(4, "0")}-${pad2(month)}-${pad2(day)}`;
  return isValidIsoDate(iso) ? iso : null;
}

const DATE_PATTERN =
  /(?<!\d)(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)|(?<!\d)(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{4})(?!\d)|(?<!\d)(\d{1,2})[\s,-]+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)[\s,-]+(\d{4})(?!\d)/gi;

/**
 * Extract valid calendar dates from raw OCR text in `YYYY-MM-DD` format.
 * Prioritizes `DD-MM-YYYY` (Indian standard) alongside ISO and named-month formats.
 */
export function extractDatesFromText(rawText: string): ExtractedDateMatch[] {
  const lines = rawText.split(/\r?\n/);
  const matches: ExtractedDateMatch[] = [];

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const lineText = lines[lineIndex] ?? "";
    DATE_PATTERN.lastIndex = 0;

    let match: RegExpExecArray | null;
    while ((match = DATE_PATTERN.exec(lineText)) !== null) {
      let isoDate: string | null = null;

      if (match[1] && match[2] && match[3]) {
        isoDate = toValidIsoDate(
          Number(match[1]),
          Number(match[2]),
          Number(match[3])
        );
      } else if (match[4] && match[5] && match[6]) {
        const first = Number(match[4]);
        const second = Number(match[5]);
        const year = Number(match[6]);
        // Default to DD-MM-YYYY; fall back to MM-DD-YYYY only if month > 12.
        isoDate =
          toValidIsoDate(year, second, first) ??
          (second > 12 ? toValidIsoDate(year, first, second) : null);
      } else if (match[7] && match[8] && match[9]) {
        const day = Number(match[7]);
        const month = MONTH_INDEX_BY_NAME[match[8].toLowerCase()];
        const year = Number(match[9]);
        if (month) {
          isoDate = toValidIsoDate(year, month, day);
        }
      }

      if (isoDate) {
        matches.push({
          isoDate,
          rawMatch: match[0],
          lineIndex,
          columnIndex: match.index,
          lineText,
        });
      }
    }
  }

  return matches;
}
