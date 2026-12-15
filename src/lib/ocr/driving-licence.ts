import { buildItemTitle } from "@/lib/items/title";
import { ID_LAST4_REGEX } from "@/lib/validations/item";
import { extractDatesFromText, type ExtractedDateMatch } from "./dates";
import {
  matchCategoryByHint,
  matchMemberByName,
  toTitleCaseName,
} from "./match-member";
import type {
  OcrAlternateDate,
  OcrExtractedFields,
  OcrParseContext,
} from "./types";

type DateKind =
  "dob" | "issue" | "expiry_nt" | "expiry_tr" | "expiry" | "unknown";

type ClassifiedDate = {
  isoDate: string;
  kind: DateKind;
  label: string;
};

const DL_LABEL_REGEX =
  /(?:d\.?[ \t]*l\.?[ \t]*(?:no|num|number)?|licen[cs]e[ \t]*(?:no|num|number)?)[ \t]*[:.\-#]?[ \t]*([A-Z]{2}[ \t\-]?\d{1,2}[ \t\-]?(?:[A-Z0-9][ \t\-]?){6,16})/gi;

const INDIAN_DL_NUMBER_REGEX =
  /\b([A-Z]{2}[ \t\-]?\d{1,2}[ \t\-]?(?:19|20)\d{2}[ \t\-]?\d{5,8})\b/gi;

const GENERIC_ID_LAST4_FALLBACK_REGEX = /\b([A-Z]{2}\d{2}[A-Z0-9]{7,13})\b/gi;

function sanitizeLast4(candidate: string): string | null {
  const cleaned = candidate.replace(/[^A-Za-z0-9]/g, "");
  if (cleaned.length < 8) {
    return null;
  }
  const digitCount = (cleaned.match(/\d/g) ?? []).length;
  if (digitCount < 6) {
    return null;
  }
  const last4 = cleaned.slice(-4).toUpperCase();
  return ID_LAST4_REGEX.test(last4) ? last4 : null;
}

/** Extract only the last 4 alphanumeric characters of an Indian Driving Licence number. */
export function extractDrivingLicenceIdLast4(rawText: string): string | null {
  INDIAN_DL_NUMBER_REGEX.lastIndex = 0;
  const standardMatch = INDIAN_DL_NUMBER_REGEX.exec(rawText);
  if (standardMatch?.[1]) {
    const last4 = sanitizeLast4(standardMatch[1]);
    if (last4) {
      return last4;
    }
  }

  DL_LABEL_REGEX.lastIndex = 0;
  let labeledMatch: RegExpExecArray | null;
  while ((labeledMatch = DL_LABEL_REGEX.exec(rawText)) !== null) {
    const candidate = labeledMatch[1] ?? "";
    const last4 = sanitizeLast4(candidate);
    if (last4) {
      return last4;
    }
  }

  GENERIC_ID_LAST4_FALLBACK_REGEX.lastIndex = 0;
  const fallbackMatch = GENERIC_ID_LAST4_FALLBACK_REGEX.exec(rawText);
  if (fallbackMatch?.[1]) {
    const last4 = sanitizeLast4(fallbackMatch[1]);
    if (last4) {
      return last4;
    }
  }

  return null;
}

const GUARDIAN_OR_NOISE_LINE_RE =
  /\b(?:father|mother|husband|wife|guardian|s\/o|d\/o|w\/o|s\/d\/w|son\s+of|daughter\s+of|wife\s+of|address|blood|rto|authority|licen[cs]e|union|transport|state|government|republic|india|valid|expiry|issue|dob|birth)\b/i;

function cleanCapturedName(raw: string): string | null {
  const stripped = raw
    .replace(
      /\b(?:s\/o|d\/o|w\/o|s\/d\/w|dob|d\.o\.b|date\s+of\s+birth|bg|blood)\b.*$/i,
      ""
    )
    .replace(/[^A-Za-z\s.]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (stripped.length < 3) {
    return null;
  }
  const words = stripped.split(" ").filter((w) => w.length >= 1);
  if (words.length === 0 || words.length > 6) {
    return null;
  }
  return toTitleCaseName(stripped);
}

/** Extract the licence holder's name from Indian DL OCR text. */
export function extractDrivingLicenceHolderName(
  rawText: string
): string | null {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    if (
      /\b(?:father|mother|husband|wife|guardian|s\/d\/w|son|daughter)\b/i.test(
        line
      )
    ) {
      continue;
    }

    const sameLineMatch =
      /^(?:holder(?:'s)?\s*)?name\s*[:\-]?\s+([A-Za-z][A-Za-z\s.]{2,60})$/i.exec(
        line
      ) ?? /\bname\s*[:\-]\s*([A-Za-z][A-Za-z\s.]{2,60})$/i.exec(line);

    if (sameLineMatch?.[1]) {
      const cleaned = cleanCapturedName(sameLineMatch[1]);
      if (cleaned && !GUARDIAN_OR_NOISE_LINE_RE.test(cleaned)) {
        return cleaned;
      }
    }

    if (/^(?:holder(?:'s)?\s*)?name\s*[:\-]?$/i.test(line)) {
      const nextLine = lines[i + 1];
      if (nextLine && !GUARDIAN_OR_NOISE_LINE_RE.test(nextLine)) {
        const cleaned = cleanCapturedName(nextLine);
        if (cleaned) {
          return cleaned;
        }
      }
    }
  }

  return null;
}

function classifyLabelSnippet(snippet: string): {
  kind: DateKind;
  label: string;
} {
  const text = snippet.toLowerCase();

  if (/\b(?:d\.?o\.?b|date\s+of\s+birth|birth)\b/.test(text)) {
    return { kind: "dob", label: "Date of birth" };
  }

  if (
    /\b(?:valid\s*(?:till|upto|to)?\s*\(?\s*nt\s*\)?|nt\s*validity|non[\s-]*transport)\b/.test(
      text
    )
  ) {
    return { kind: "expiry_nt", label: "Validity (NT)" };
  }

  if (
    /\b(?:valid\s*(?:till|upto|to)?\s*\(?\s*tr\s*\)?|tr\s*validity|\btransport\b)\b/.test(
      text
    )
  ) {
    return { kind: "expiry_tr", label: "Validity (TR)" };
  }

  if (
    /\b(?:valid\s*(?:till|upto|until|to)|expir(?:y|es|ation)|exp\b|validity)\b/.test(
      text
    )
  ) {
    return { kind: "expiry", label: "Valid till" };
  }

  if (
    /\b(?:d\.?o\.?i|date\s+of\s+(?:first\s+)?issue|issue\s*date|issued\s*(?:on|date)?|valid\s*from)\b/.test(
      text
    )
  ) {
    return { kind: "issue", label: "Issue date" };
  }

  return { kind: "unknown", label: "Detected date" };
}

function extractOrderedColumnLabels(
  headerLine: string
): Array<{ kind: DateKind; label: string }> {
  const patterns: Array<{ regex: RegExp; kind: DateKind; label: string }> = [
    {
      regex: /\b(?:d\.?o\.?b|date\s+of\s+birth|birth)\b/gi,
      kind: "dob",
      label: "Date of birth",
    },
    {
      regex:
        /\b(?:d\.?o\.?i|date\s+of\s+(?:first\s+)?issue|issue\s*date|issued\s*(?:on|date)?|valid\s*from)\b/gi,
      kind: "issue",
      label: "Issue date",
    },
    {
      regex:
        /\b(?:valid(?:ity)?\s*(?:till|upto)?\s*\(?\s*nt\s*\)?|non[\s-]*transport)\b/gi,
      kind: "expiry_nt",
      label: "Validity (NT)",
    },
    {
      regex:
        /\b(?:valid(?:ity)?\s*(?:till|upto)?\s*\(?\s*tr\s*\)?|(?<!non[\s-])transport)\b/gi,
      kind: "expiry_tr",
      label: "Validity (TR)",
    },
    {
      regex: /\b(?:valid\s*(?:till|upto|until)|expir(?:y|es|ation)|exp)\b/gi,
      kind: "expiry",
      label: "Valid till",
    },
  ];

  const found: Array<{ index: number; kind: DateKind; label: string }> = [];
  for (const entry of patterns) {
    entry.regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = entry.regex.exec(headerLine)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      const overlaps = found.some(
        (existing) => Math.abs(existing.index - start) < 4
      );
      if (!overlaps && end > start) {
        found.push({ index: start, kind: entry.kind, label: entry.label });
      }
    }
  }

  return found
    .sort((a, b) => a.index - b.index)
    .map(({ kind, label }) => ({ kind, label }));
}

function classifyDates(rawText: string): ClassifiedDate[] {
  const lines = rawText.split(/\r?\n/);
  const matches = extractDatesFromText(rawText);
  if (matches.length === 0) {
    return [];
  }

  const matchesByLine = new Map<number, ExtractedDateMatch[]>();
  for (const m of matches) {
    const list = matchesByLine.get(m.lineIndex) ?? [];
    list.push(m);
    matchesByLine.set(m.lineIndex, list);
  }

  const results: ClassifiedDate[] = [];

  for (const [lineIndex, lineMatches] of matchesByLine.entries()) {
    const lineText = lines[lineIndex] ?? "";

    // Special case: Indian smart card row like "NT 12-04-2019 11-04-2039" or "TR 12-04-2019 11-04-2024".
    if (lineMatches.length === 2) {
      const firstDate = lineMatches[0];
      const secondDate = lineMatches[1];
      if (firstDate && secondDate && secondDate.isoDate > firstDate.isoDate) {
        if (/\b(?:nt|non[\s-]*transport)\b/i.test(lineText)) {
          results.push(
            {
              isoDate: firstDate.isoDate,
              kind: "issue",
              label: "Issue / Valid from (NT)",
            },
            {
              isoDate: secondDate.isoDate,
              kind: "expiry_nt",
              label: "Validity (NT)",
            }
          );
          continue;
        }
        if (/\b(?:tr|transport)\b/i.test(lineText)) {
          results.push(
            {
              isoDate: firstDate.isoDate,
              kind: "issue",
              label: "Issue / Valid from (TR)",
            },
            {
              isoDate: secondDate.isoDate,
              kind: "expiry_tr",
              label: "Validity (TR)",
            }
          );
          continue;
        }
      }
    }

    // Check preceding header line for columnar dates (e.g. "Issue Date   Validity(NT)" above "12-04-2019  11-04-2039").
    let headerLabels: Array<{ kind: DateKind; label: string }> = [];
    for (let lookback = 1; lookback <= 2; lookback += 1) {
      const prevLine = lines[lineIndex - lookback]?.trim() ?? "";
      if (!prevLine) continue;
      if ((matchesByLine.get(lineIndex - lookback)?.length ?? 0) > 0) break;
      const extracted = extractOrderedColumnLabels(prevLine);
      if (extracted.length > 0) {
        headerLabels = extracted;
        break;
      }
    }

    for (let idx = 0; idx < lineMatches.length; idx += 1) {
      const m = lineMatches[idx];
      if (!m) continue;
      const prevMatch = idx > 0 ? lineMatches[idx - 1] : undefined;
      const sliceStart = prevMatch
        ? prevMatch.columnIndex + prevMatch.rawMatch.length
        : 0;
      const precedingSlice = lineText.slice(sliceStart, m.columnIndex);
      let classified = classifyLabelSnippet(precedingSlice);

      // Some cards print the tag right after the date, e.g. "11-04-2039 (NT)".
      if (classified.kind === "unknown") {
        const nextMatch = lineMatches[idx + 1];
        const sliceEnd = nextMatch ? nextMatch.columnIndex : lineText.length;
        const trailingSlice = lineText.slice(
          m.columnIndex + m.rawMatch.length,
          sliceEnd
        );
        if (/^\s*\(?\s*nt\s*\)?\b/i.test(trailingSlice)) {
          classified = { kind: "expiry_nt", label: "Validity (NT)" };
        } else if (/^\s*\(?\s*tr\s*\)?\b/i.test(trailingSlice)) {
          classified = { kind: "expiry_tr", label: "Validity (TR)" };
        }
      }

      if (classified.kind === "unknown") {
        if (headerLabels.length === lineMatches.length && headerLabels[idx]) {
          classified = headerLabels[idx];
        } else if (
          lineMatches.length === 1 &&
          headerLabels.length === 1 &&
          headerLabels[0]
        ) {
          classified = headerLabels[0];
        }
      }

      results.push({
        isoDate: m.isoDate,
        kind: classified.kind,
        label: classified.label,
      });
    }
  }

  return results;
}

/**
 * Parse raw OCR text from an Indian Driving Licence (front and/or back).
 * Strictly excludes DOB and returns only `idLast4` for ID privacy.
 */
export function parseDrivingLicenceOcr(
  rawText: string,
  context: OcrParseContext
): OcrExtractedFields {
  const category = matchCategoryByHint(context.categories, "Driving licence");
  const holderName = extractDrivingLicenceHolderName(rawText);
  const matchedMember = matchMemberByName(holderName, context.members);
  const idLast4 = extractDrivingLicenceIdLast4(rawText);
  const classifiedDates = classifyDates(rawText);

  const nonDobDates = classifiedDates.filter((d) => d.kind !== "dob");

  let issueDate = nonDobDates.find((d) => d.kind === "issue")?.isoDate ?? null;

  const primaryExpiryCandidate =
    nonDobDates.find((d) => d.kind === "expiry_nt") ??
    nonDobDates.find((d) => d.kind === "expiry") ??
    nonDobDates.find((d) => d.kind === "expiry_tr") ??
    null;

  let expiryDate = primaryExpiryCandidate?.isoDate ?? null;

  // Unlabeled date fallback when explicit expiry keywords were garbled by OCR.
  if (!expiryDate && nonDobDates.length > 0) {
    const sortedUnique = Array.from(
      new Set(nonDobDates.map((d) => d.isoDate))
    ).sort();

    // Filter out probable unlabeled DOB if we have 3+ dates spanning > 18 years before the middle date.
    let candidates = sortedUnique;
    if (candidates.length >= 3) {
      const firstYear = Number(candidates[0]?.slice(0, 4) ?? 0);
      const secondYear = Number(candidates[1]?.slice(0, 4) ?? 0);
      if (secondYear - firstYear >= 16) {
        candidates = candidates.slice(1);
      }
    }

    if (candidates.length >= 2 && !issueDate) {
      issueDate = candidates[0] ?? null;
      expiryDate = candidates[candidates.length - 1] ?? null;
    } else {
      const minIssueDate = issueDate;
      const candidateAfterIssue = minIssueDate
        ? candidates.filter((d) => d >= minIssueDate)
        : candidates;
      expiryDate =
        candidateAfterIssue[candidateAfterIssue.length - 1] ??
        candidates[candidates.length - 1] ??
        null;
    }
  }

  // If expiry was labeled but issue date was unlabeled, infer earliest non-DOB date before expiry
  // (excluding probable DOB if it's > 25 years earlier than a 20-year licence or multiple exist).
  if (!issueDate && expiryDate) {
    const earlierUnknowns = nonDobDates
      .filter((d) => d.kind === "unknown" && d.isoDate < expiryDate)
      .map((d) => d.isoDate)
      .sort();
    if (earlierUnknowns.length > 0) {
      issueDate = earlierUnknowns[earlierUnknowns.length - 1] ?? null;
    }
  }

  // Collect alternate non-DOB dates for one-click switching (e.g. TR vs NT).
  const alternateMap = new Map<string, OcrAlternateDate>();
  for (const item of nonDobDates) {
    if (item.isoDate === expiryDate) continue;
    if (item.kind === "issue" && item.isoDate === issueDate) continue;
    if (!alternateMap.has(item.isoDate)) {
      alternateMap.set(item.isoDate, {
        date: item.isoDate,
        label: item.label,
      });
    }
  }

  const ownerDisplayName = matchedMember?.name ?? holderName;
  const title = buildItemTitle({
    ownerName: ownerDisplayName,
    typeLabel: category?.name ?? "Driving licence",
    idLast4,
  });

  const warnings: string[] = [];
  if (!expiryDate) {
    warnings.push(
      "Could not reliably detect the expiry date. Please enter it manually or try scanning the back side."
    );
  }
  if (!idLast4) {
    warnings.push(
      "Could not detect the Driving Licence number. You can enter the last 4 characters manually."
    );
  }
  if (
    typeof context.confidence === "number" &&
    context.confidence > 0 &&
    context.confidence < 55
  ) {
    warnings.push(
      "OCR image quality was low. Double-check all pre-filled fields before saving."
    );
  }

  return {
    documentType: "driving_licence",
    title,
    categoryId: category?.id ?? null,
    categoryHint: "Driving licence",
    holderName,
    matchedMemberId: matchedMember?.id ?? null,
    issueDate,
    expiryDate,
    idLast4,
    alternateExpiryDates: Array.from(alternateMap.values()),
    rawText,
    confidence: context.confidence ?? null,
    warnings,
  };
}
