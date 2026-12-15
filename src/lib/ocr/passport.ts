import { isValidIsoDate } from "@/lib/dates";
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

type PassportDateKind = "dob" | "issue" | "expiry" | "unknown";

type ClassifiedDate = {
  isoDate: string;
  kind: PassportDateKind;
  label: string;
};

type MrzParsed = {
  holderName: string | null;
  idLast4: string | null;
  dobDate: string | null;
  expiryDate: string | null;
};

function normalizeMrzDigits(slice: string): string {
  return slice
    .toUpperCase()
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1")
    .replace(/Z/g, "2")
    .replace(/S/g, "5")
    .replace(/B/g, "8");
}

function parseMrzYyMmDd(
  rawSlice: string,
  pivotYearTwoDigits: number
): string | null {
  const digits = normalizeMrzDigits(rawSlice);
  if (!/^\d{6}$/.test(digits)) {
    return null;
  }

  const yy = Number(digits.slice(0, 2));
  const mm = digits.slice(2, 4);
  const dd = digits.slice(4, 6);
  const fullYear = yy <= pivotYearTwoDigits ? 2000 + yy : 1900 + yy;
  const iso = `${fullYear}-${mm}-${dd}`;
  return isValidIsoDate(iso) ? iso : null;
}

function sanitizePassportLast4(candidate: string): string | null {
  const cleaned = candidate.replace(/[^A-Za-z0-9]/g, "");
  if (cleaned.length < 6) {
    return null;
  }
  const digitCount = (cleaned.match(/\d/g) ?? []).length;
  if (digitCount < 4) {
    return null;
  }
  const last4 = cleaned.slice(-4).toUpperCase();
  return ID_LAST4_REGEX.test(last4) ? last4 : null;
}

/**
 * Parse ICAO 9303 TD3 2-line passport MRZ when present in OCR text.
 * Returns only `idLast4` (never the full passport number).
 */
export function parsePassportMrz(rawText: string): MrzParsed {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, "").toUpperCase())
    .filter((line) => line.length >= 25);

  let holderName: string | null = null;
  let idLast4: string | null = null;
  let dobDate: string | null = null;
  let expiryDate: string | null = null;

  for (const line of lines) {
    // Line 1: P<INDPARMAR<<DHRUV<J<<<<<<<
    if (
      !holderName &&
      /^P[A-Z<][A-Z<]{3}[A-Z<]{5,}/.test(line) &&
      line.includes("<")
    ) {
      const nameSection = line.slice(5).replace(/<+$/, "");
      if (nameSection.includes("<<")) {
        const [rawSurname, rawGiven] = nameSection.split("<<", 2);
        const surname = (rawSurname ?? "").replace(/</g, " ").trim();
        const given = (rawGiven ?? "").replace(/</g, " ").trim();
        const combined = [given, surname].filter(Boolean).join(" ").trim();
        if (combined.length >= 3 && /^[A-Za-z\s]+$/.test(combined)) {
          holderName = toTitleCaseName(combined);
        }
      }
    }

    // Line 2: <9-char passport no><check><3-char nat><6-digit dob><check><sex><6-digit expiry>
    const line2Match =
      /^([A-Z0-9<]{9})[0-9OIlSBZ<]([A-Z<]{3})([0-9OIlSBZ]{6})[0-9OIlSBZ<][MFX<]([0-9OIlSBZ]{6})/.exec(
        line
      );
    if (line2Match) {
      const rawPassportNo = (line2Match[1] ?? "").replace(/</g, "");
      if (!idLast4 && rawPassportNo) {
        idLast4 = sanitizePassportLast4(rawPassportNo);
      }
      if (!dobDate && line2Match[3]) {
        dobDate = parseMrzYyMmDd(line2Match[3], 29);
      }
      if (!expiryDate && line2Match[4]) {
        expiryDate = parseMrzYyMmDd(line2Match[4], 79);
      }
    }
  }

  return { holderName, idLast4, dobDate, expiryDate };
}

const PASSPORT_LABEL_REGEX =
  /(?:passport[ \t]*(?:no\.?|num|number|#)|no\.?[ \t]*of[ \t]*passport)[ \t]*[:.\-#]?[ \t]*([A-Z0-9][A-Z0-9 \t\-]{5,14})/gi;

const INDIAN_PASSPORT_NUMBER_REGEX = /\b([A-PR-WY][0-9]{7})\b/;

/** Extract only the last 4 alphanumeric characters of a passport number. */
export function extractPassportIdLast4(
  rawText: string,
  mrzIdLast4: string | null
): string | null {
  if (mrzIdLast4) {
    return mrzIdLast4;
  }

  PASSPORT_LABEL_REGEX.lastIndex = 0;
  let labeledMatch: RegExpExecArray | null;
  while ((labeledMatch = PASSPORT_LABEL_REGEX.exec(rawText)) !== null) {
    const candidate = labeledMatch[1] ?? "";
    const last4 = sanitizePassportLast4(candidate);
    if (last4) {
      return last4;
    }
  }

  const indianMatch = INDIAN_PASSPORT_NUMBER_REGEX.exec(rawText);
  if (indianMatch?.[1]) {
    const last4 = sanitizePassportLast4(indianMatch[1]);
    if (last4) {
      return last4;
    }
  }

  return null;
}

const GUARDIAN_OR_NOISE_RE =
  /\b(?:father|mother|spouse|husband|wife|guardian|place\s+of|nationality|country|republic|india|passport|date\s+of|sex|type|code|address)\b/i;

function cleanVisualName(raw: string): string | null {
  const cleaned = raw
    .replace(/[^A-Za-z\s.]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length < 2) {
    return null;
  }
  const words = cleaned.split(" ").filter(Boolean);
  if (words.length === 0 || words.length > 6) {
    return null;
  }
  return toTitleCaseName(cleaned);
}

/** Extract holder name from VIZ labels (`Surname` + `Given Name(s)` or `Name:`). */
export function extractPassportVisualName(rawText: string): string | null {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  let surname: string | null = null;
  let givenName: string | null = null;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    if (/\b(?:father|mother|spouse|husband|wife|guardian)\b/i.test(line)) {
      continue;
    }

    const surnameInline =
      /^surname\s*[:\-]?\s+([A-Za-z][A-Za-z\s.]{1,40})$/i.exec(line);
    if (surnameInline?.[1]) {
      const candidate = cleanVisualName(surnameInline[1]);
      if (candidate && !GUARDIAN_OR_NOISE_RE.test(candidate)) {
        surname = candidate;
      }
      continue;
    }
    if (/^surname\s*[:\-]?$/i.test(line)) {
      const next = lines[i + 1];
      if (next && !GUARDIAN_OR_NOISE_RE.test(next)) {
        surname = cleanVisualName(next);
      }
      continue;
    }

    const givenInline =
      /^given\s*name(?:\(?s\)?)?\s*[:\-]?\s+([A-Za-z][A-Za-z\s.]{1,50})$/i.exec(
        line
      );
    if (givenInline?.[1]) {
      const candidate = cleanVisualName(givenInline[1]);
      if (candidate && !GUARDIAN_OR_NOISE_RE.test(candidate)) {
        givenName = candidate;
      }
      continue;
    }
    if (/^given\s*name(?:\(?s\)?)?\s*[:\-]?$/i.test(line)) {
      const next = lines[i + 1];
      if (next && !GUARDIAN_OR_NOISE_RE.test(next)) {
        givenName = cleanVisualName(next);
      }
      continue;
    }

    const nameInline =
      /^(?:holder(?:'s)?\s*)?name\s*[:\-]\s*([A-Za-z][A-Za-z\s.]{2,50})$/i.exec(
        line
      );
    if (nameInline?.[1]) {
      const candidate = cleanVisualName(nameInline[1]);
      if (candidate && !GUARDIAN_OR_NOISE_RE.test(candidate)) {
        return candidate;
      }
    }
  }

  if (givenName && surname) {
    return `${givenName} ${surname}`;
  }
  return givenName ?? surname ?? null;
}

function classifyPassportSnippet(snippet: string): {
  kind: PassportDateKind;
  label: string;
} {
  const text = snippet.toLowerCase();
  if (/\b(?:d\.?o\.?b|date\s+of\s+birth|birth)\b/.test(text)) {
    return { kind: "dob", label: "Date of birth" };
  }
  if (
    /\b(?:date\s+of\s+expir(?:y|ation)|expir(?:y|ation)\s*date|valid\s*(?:till|upto|until|thru)|exp\b)\b/.test(
      text
    )
  ) {
    return { kind: "expiry", label: "Date of expiry" };
  }
  if (
    /\b(?:date\s+of\s+issue|issue\s*date|issued\s*(?:on|date)?|doi\b)\b/.test(
      text
    )
  ) {
    return { kind: "issue", label: "Date of issue" };
  }
  return { kind: "unknown", label: "Detected date" };
}

function extractPassportHeaderLabels(
  headerLine: string
): Array<{ kind: PassportDateKind; label: string }> {
  const patterns: Array<{
    regex: RegExp;
    kind: PassportDateKind;
    label: string;
  }> = [
    {
      regex: /\b(?:d\.?o\.?b|date\s+of\s+birth|birth)\b/gi,
      kind: "dob",
      label: "Date of birth",
    },
    {
      regex: /\b(?:date\s+of\s+issue|issue\s*date|issued|doi)\b/gi,
      kind: "issue",
      label: "Date of issue",
    },
    {
      regex:
        /\b(?:date\s+of\s+expir(?:y|ation)|expir(?:y|ation)\s*date|valid\s*(?:till|upto|until)|exp)\b/gi,
      kind: "expiry",
      label: "Date of expiry",
    },
  ];

  const found: Array<{ index: number; kind: PassportDateKind; label: string }> =
    [];
  for (const entry of patterns) {
    entry.regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = entry.regex.exec(headerLine)) !== null) {
      const start = m.index;
      const overlaps = found.some(
        (existing) => Math.abs(existing.index - start) < 4
      );
      if (!overlaps) {
        found.push({ index: start, kind: entry.kind, label: entry.label });
      }
    }
  }

  return found
    .sort((a, b) => a.index - b.index)
    .map(({ kind, label }) => ({ kind, label }));
}

function classifyVisualDates(
  rawText: string,
  mrzDob: string | null
): ClassifiedDate[] {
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

    let headerLabels: Array<{ kind: PassportDateKind; label: string }> = [];
    for (let lookback = 1; lookback <= 2; lookback += 1) {
      const prevLine = lines[lineIndex - lookback]?.trim() ?? "";
      if (!prevLine) continue;
      if ((matchesByLine.get(lineIndex - lookback)?.length ?? 0) > 0) break;
      const extracted = extractPassportHeaderLabels(prevLine);
      if (extracted.length > 0) {
        headerLabels = extracted;
        break;
      }
    }

    for (let idx = 0; idx < lineMatches.length; idx += 1) {
      const m = lineMatches[idx];
      if (!m) continue;

      if (mrzDob && m.isoDate === mrzDob) {
        results.push({
          isoDate: m.isoDate,
          kind: "dob",
          label: "Date of birth",
        });
        continue;
      }

      const prevMatch = idx > 0 ? lineMatches[idx - 1] : undefined;
      const sliceStart = prevMatch
        ? prevMatch.columnIndex + prevMatch.rawMatch.length
        : 0;
      const precedingSlice = lineText.slice(sliceStart, m.columnIndex);
      let classified = classifyPassportSnippet(precedingSlice);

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
 * Parse raw OCR text from a Passport (ICAO MRZ + visual zone).
 * Strictly excludes DOB and returns only `idLast4` for ID privacy.
 */
export function parsePassportOcr(
  rawText: string,
  context: OcrParseContext
): OcrExtractedFields {
  const category = matchCategoryByHint(context.categories, "Passport");
  const mrz = parsePassportMrz(rawText);
  const visualName = extractPassportVisualName(rawText);
  const holderName = visualName ?? mrz.holderName;
  const matchedMember =
    matchMemberByName(holderName, context.members) ??
    matchMemberByName(mrz.holderName, context.members);

  const idLast4 = extractPassportIdLast4(rawText, mrz.idLast4);
  const classifiedDates = classifyVisualDates(rawText, mrz.dobDate);
  const nonDobDates = classifiedDates.filter((d) => d.kind !== "dob");

  let issueDate = nonDobDates.find((d) => d.kind === "issue")?.isoDate ?? null;

  const visualExpiry =
    nonDobDates.find((d) => d.kind === "expiry")?.isoDate ?? null;

  let expiryDate = mrz.expiryDate ?? visualExpiry;

  // Unlabeled date fallback when neither MRZ nor explicit expiry label was parsed.
  if (!expiryDate && nonDobDates.length > 0) {
    const sortedUnique = Array.from(
      new Set(nonDobDates.map((d) => d.isoDate))
    ).sort();
    const minIssueDate = issueDate;
    const candidates = minIssueDate
      ? sortedUnique.filter((d) => d >= minIssueDate)
      : sortedUnique;
    expiryDate =
      candidates[candidates.length - 1] ??
      sortedUnique[sortedUnique.length - 1] ??
      null;
  }

  if (!issueDate && expiryDate) {
    const earlierUnknowns = nonDobDates
      .filter((d) => d.kind === "unknown" && d.isoDate < expiryDate)
      .map((d) => d.isoDate)
      .sort();
    if (earlierUnknowns.length > 0) {
      issueDate = earlierUnknowns[earlierUnknowns.length - 1] ?? null;
    }
  }

  const alternateMap = new Map<string, OcrAlternateDate>();
  if (visualExpiry && mrz.expiryDate && visualExpiry !== mrz.expiryDate) {
    alternateMap.set(visualExpiry, {
      date: visualExpiry,
      label: "Visual expiry",
    });
  }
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
    typeLabel: category?.name ?? "Passport",
    idLast4,
  });

  const warnings: string[] = [];
  if (!expiryDate) {
    warnings.push(
      "Could not reliably detect the expiry date. Ensure the bottom MRZ lines and Date of Expiry are sharp."
    );
  }
  if (!idLast4) {
    warnings.push(
      "Could not detect the Passport number. You can enter the last 4 characters manually."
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
    documentType: "passport",
    title,
    categoryId: category?.id ?? null,
    categoryHint: "Passport",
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
