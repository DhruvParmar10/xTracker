import { isValidIsoDate } from "@/lib/dates";
import { ID_LAST4_REGEX } from "@/lib/validations/item";
import { extractDatesFromText } from "./dates";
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

type CardDateKind = "issue" | "expiry" | "ignore" | "unknown";

type CardDateCandidate = {
  isoDate: string;
  issueIsoDate: string;
  displayMmYy: string;
  kind: CardDateKind;
  label: string;
};

const GROUPED_PAN_REGEX =
  /(?<!\d)(\d{4}[ \t\-]+\d{4}[ \t\-]+\d{4}[ \t\-]+\d{4})(?!\d)/g;
const AMEX_PAN_REGEX = /(?<!\d)(3\d{3}[ \t\-]+\d{6}[ \t\-]+\d{5})(?!\d)/g;
const MASKED_PAN_REGEX = /(?:[X*•#x]{4}[ \t\-]+){2,3}(\d{4})(?!\d)/gi;
const CONTINUOUS_PAN_REGEX = /(?<!\d)(\d{13,19})(?!\d)/g;

const CARD_MONTH_YEAR_REGEX =
  /(?<![\d/.-])(0[1-9]|1[0-2])\s*[/-]\s*((?:20)?\d{2})(?![\d/.-])/g;

function lastDayOfMonthIso(year: number, month: number): string | null {
  if (year < 2000 || year > 2099 || month < 1 || month > 12) {
    return null;
  }
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const iso = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  return isValidIsoDate(iso) ? iso : null;
}

function firstDayOfMonthIso(year: number, month: number): string | null {
  if (year < 1990 || year > 2099 || month < 1 || month > 12) {
    return null;
  }
  const iso = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-01`;
  return isValidIsoDate(iso) ? iso : null;
}

function sanitizeCardLast4(digits: string): string | null {
  const cleaned = digits.replace(/\D/g, "");
  if (cleaned.length < 4) {
    return null;
  }
  const last4 = cleaned.slice(-4);
  return ID_LAST4_REGEX.test(last4) ? last4 : null;
}

/**
 * Extract only the last 4 digits of a credit/debit card number.
 * Never returns the full card number.
 */
export function extractCardIdLast4(rawText: string): string | null {
  const groupedMatch = GROUPED_PAN_REGEX.exec(rawText);
  GROUPED_PAN_REGEX.lastIndex = 0;
  if (groupedMatch?.[1]) {
    return sanitizeCardLast4(groupedMatch[1]);
  }

  const amexMatch = AMEX_PAN_REGEX.exec(rawText);
  AMEX_PAN_REGEX.lastIndex = 0;
  if (amexMatch?.[1]) {
    return sanitizeCardLast4(amexMatch[1]);
  }

  const maskedMatch = MASKED_PAN_REGEX.exec(rawText);
  MASKED_PAN_REGEX.lastIndex = 0;
  if (maskedMatch?.[1]) {
    return sanitizeCardLast4(maskedMatch[1]);
  }

  const continuousMatch = CONTINUOUS_PAN_REGEX.exec(rawText);
  CONTINUOUS_PAN_REGEX.lastIndex = 0;
  if (continuousMatch?.[1]) {
    return sanitizeCardLast4(continuousMatch[1]);
  }

  // Fallback for "Card ending in 4242" / "Last 4: 4242"
  const endingMatch =
    /\b(?:ending(?:\s+in)?|last\s*4|card\s*no\.?)\s*[:\-]?\s*(?:[X*•x\s\-]*)(\d{4})\b/i.exec(
      rawText
    );
  if (endingMatch?.[1]) {
    return sanitizeCardLast4(endingMatch[1]);
  }

  return null;
}

/** Mask any 13-19 digit PAN sequences in raw OCR text before surfacing it in UI memory. */
export function maskCardNumbersInText(rawText: string): string {
  return rawText
    .replace(GROUPED_PAN_REGEX, (match) => {
      const last4 = match.replace(/\D/g, "").slice(-4);
      return `•••• •••• •••• ${last4}`;
    })
    .replace(AMEX_PAN_REGEX, (match) => {
      const last4 = match.replace(/\D/g, "").slice(-4);
      return `•••• •••••• •${last4}`;
    })
    .replace(CONTINUOUS_PAN_REGEX, (match) => {
      const last4 = match.slice(-4);
      return `••••••••••••${last4}`;
    });
}

function classifyCardDateSnippet(snippet: string): {
  kind: CardDateKind;
  label: string;
} {
  const text = snippet.toLowerCase();

  if (/\b(?:member\s*since|since|dob|birth)\b/.test(text)) {
    return { kind: "ignore", label: "Member since" };
  }
  if (
    /\b(?:valid\s*(?:thru|through|to|till|upto|until)|good\s*thru|expir(?:y|es|ation)|exp\b|thru)\b/.test(
      text
    )
  ) {
    return { kind: "expiry", label: "Valid thru" };
  }
  if (/\b(?:valid\s*from|from|issued|issue)\b/.test(text)) {
    return { kind: "issue", label: "Valid from" };
  }

  return { kind: "unknown", label: "Detected date" };
}

function extractCardDates(rawText: string): CardDateCandidate[] {
  const lines = rawText.split(/\r?\n/);
  const candidates: CardDateCandidate[] = [];

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const lineText = lines[lineIndex] ?? "";
    const prevLine = lines[lineIndex - 1] ?? "";
    CARD_MONTH_YEAR_REGEX.lastIndex = 0;

    const lineMatches: Array<{
      month: number;
      year: number;
      raw: string;
      index: number;
    }> = [];
    let match: RegExpExecArray | null;
    while ((match = CARD_MONTH_YEAR_REGEX.exec(lineText)) !== null) {
      const month = Number(match[1]);
      const yearRaw = match[2] ?? "";
      const year =
        yearRaw.length === 2 ? 2000 + Number(yearRaw) : Number(yearRaw);
      lineMatches.push({
        month,
        year,
        raw: match[0],
        index: match.index,
      });
    }

    for (let idx = 0; idx < lineMatches.length; idx += 1) {
      const m = lineMatches[idx];
      if (!m) continue;
      const expiryIso = lastDayOfMonthIso(m.year, m.month);
      const issueIso = firstDayOfMonthIso(m.year, m.month);
      if (!expiryIso || !issueIso) continue;

      const prevMatch = idx > 0 ? lineMatches[idx - 1] : undefined;
      const sliceStart = prevMatch ? prevMatch.index + prevMatch.raw.length : 0;
      const precedingSlice = lineText.slice(sliceStart, m.index);
      let classified = classifyCardDateSnippet(precedingSlice);

      if (classified.kind === "unknown" && lineMatches.length === 1) {
        classified = classifyCardDateSnippet(prevLine);
      }

      if (classified.kind === "ignore") {
        continue;
      }

      candidates.push({
        isoDate: expiryIso,
        issueIsoDate: issueIso,
        displayMmYy: `${String(m.month).padStart(2, "0")}/${String(m.year).slice(-2)}`,
        kind: classified.kind,
        label: classified.label,
      });
    }
  }

  // Fallback for full DD-MM-YYYY / YYYY-MM-DD expiry dates printed on some statements/digital cards.
  if (candidates.length === 0) {
    const fullDates = extractDatesFromText(rawText);
    for (const d of fullDates) {
      const prefix = d.lineText.slice(0, d.columnIndex);
      const classified = classifyCardDateSnippet(prefix);
      if (classified.kind === "ignore") continue;
      candidates.push({
        isoDate: d.isoDate,
        issueIsoDate: d.isoDate,
        displayMmYy: d.isoDate,
        kind: classified.kind,
        label: classified.label,
      });
    }
  }

  return candidates;
}

const CARD_NON_NAME_RE =
  /\b(?:visa|mastercard|master\s*card|rupay|amex|american\s*express|diners|discover|maestro|credit|debit|prepaid|corporate|business|platinum|gold|silver|titanium|classic|signature|select|infinite|world|millennia|regalia|sapphire|coral|rubyx|emerald|magnus|amazon|flipkart|valid|thru|through|from|until|upto|expir|exp|good|member|since|bank|hdfc|icici|sbi|axis|kotak|chase|citi|citibank|hsbc|indusind|yes\s*bank|idfc|baroda|pnb|canara|federal|rbl|international|domestic|electronic|authorized|signature|cvv|cvc|cid|pin|helpline|toll\s*free|customer|care|india|limited|ltd|www|http|card|number)\b/i;

function extractCardHolderName(
  rawText: string,
  members: OcrParseContext["members"]
): string | null {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  for (const line of lines) {
    const labeled =
      /^(?:card\s*holder(?:'s)?|holder(?:'s)?|name)\s*[:\-]\s*([A-Za-z][A-Za-z\s.]{2,50})$/i.exec(
        line
      );
    if (labeled?.[1]) {
      const cleaned = labeled[1]
        .replace(/[^A-Za-z\s.]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (cleaned.length >= 3 && !CARD_NON_NAME_RE.test(cleaned)) {
        return toTitleCaseName(cleaned);
      }
    }
  }

  // First pass: check if any clean alphabetic line directly matches a household member.
  for (const line of lines) {
    if (/\d/.test(line) || CARD_NON_NAME_RE.test(line)) {
      continue;
    }
    const cleaned = line
      .replace(/[^A-Za-z\s.]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const words = cleaned.split(" ").filter((w) => w.length >= 2);
    if (words.length >= 1 && words.length <= 4) {
      if (matchMemberByName(cleaned, members)) {
        return toTitleCaseName(cleaned);
      }
    }
  }

  // Second pass: pick a likely cardholder name line (2-4 alphabetic words, all-caps or title-case).
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i] ?? "";
    if (/\d/.test(line) || CARD_NON_NAME_RE.test(line)) {
      continue;
    }
    const cleaned = line
      .replace(/[^A-Za-z\s.]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const words = cleaned.split(" ").filter((w) => w.length >= 2);
    if (words.length >= 2 && words.length <= 4) {
      return toTitleCaseName(cleaned);
    }
  }

  return null;
}

const KNOWN_BANKS: Array<{ regex: RegExp; label: string }> = [
  { regex: /\bhdfc\b/i, label: "HDFC" },
  { regex: /\bicici\b/i, label: "ICICI" },
  { regex: /\bsbi\b|\bstate\s+bank\b/i, label: "SBI" },
  { regex: /\baxis\b/i, label: "Axis" },
  { regex: /\bkotak\b/i, label: "Kotak" },
  { regex: /\bidfc\b/i, label: "IDFC" },
  { regex: /\bindusind\b/i, label: "IndusInd" },
  { regex: /\byes\s*bank\b/i, label: "Yes Bank" },
  { regex: /\bchase\b/i, label: "Chase" },
  { regex: /\bciti(?:bank)?\b/i, label: "Citi" },
  { regex: /\bhsbc\b/i, label: "HSBC" },
  { regex: /\bstandard\s+chartered\b/i, label: "Standard Chartered" },
];

const KNOWN_NETWORKS: Array<{ regex: RegExp; label: string }> = [
  { regex: /\bvisa\b/i, label: "Visa" },
  { regex: /\bmaster\s*card\b/i, label: "Mastercard" },
  { regex: /\brupay\b/i, label: "RuPay" },
  { regex: /\bamerican\s*express\b|\bamex\b/i, label: "Amex" },
  { regex: /\bdiners\b/i, label: "Diners" },
  { regex: /\bdiscover\b/i, label: "Discover" },
];

function buildCardTitle(
  rawText: string,
  ownerDisplayName: string | null
): string {
  const bank = KNOWN_BANKS.find((b) => b.regex.test(rawText))?.label ?? null;
  const network =
    KNOWN_NETWORKS.find((n) => n.regex.test(rawText))?.label ?? null;
  const cardKind = /\bcredit\b/i.test(rawText)
    ? "Credit card"
    : /\bdebit\b/i.test(rawText)
      ? "Debit card"
      : "Card";

  const descriptorParts = [bank, network, cardKind].filter(Boolean);
  const descriptor = descriptorParts.join(" ");
  return ownerDisplayName ? `${ownerDisplayName}'s ${descriptor}` : descriptor;
}

/**
 * Parse raw OCR text from a Credit or Debit card (front and/or back).
 * Extracts only `idLast4` and masks any full PAN sequences in `rawText`.
 */
export function parsePaymentCardOcr(
  rawText: string,
  context: OcrParseContext
): OcrExtractedFields {
  const category = matchCategoryByHint(
    context.categories,
    "Credit / Debit card"
  );
  const holderName = extractCardHolderName(rawText, context.members);
  const matchedMember = matchMemberByName(holderName, context.members);
  const idLast4 = extractCardIdLast4(rawText);
  const maskedRawText = maskCardNumbersInText(rawText);

  const dateCandidates = extractCardDates(rawText);
  let issueDate =
    dateCandidates.find((d) => d.kind === "issue")?.issueIsoDate ?? null;
  let expiryDate =
    dateCandidates.find((d) => d.kind === "expiry")?.isoDate ?? null;

  if (!expiryDate && dateCandidates.length > 0) {
    const sorted = [...dateCandidates].sort((a, b) =>
      a.isoDate.localeCompare(b.isoDate)
    );
    expiryDate = sorted[sorted.length - 1]?.isoDate ?? null;
    if (!issueDate && sorted.length >= 2) {
      issueDate = sorted[0]?.issueIsoDate ?? null;
    }
  }

  const alternateMap = new Map<string, OcrAlternateDate>();
  for (const item of dateCandidates) {
    if (item.isoDate === expiryDate) continue;
    if (item.kind === "issue" && item.issueIsoDate === issueDate) continue;
    if (!alternateMap.has(item.isoDate)) {
      alternateMap.set(item.isoDate, {
        date: item.isoDate,
        label: `${item.label} (${item.displayMmYy})`,
      });
    }
  }

  const ownerDisplayName = matchedMember?.name ?? holderName;
  const title = buildCardTitle(rawText, ownerDisplayName);

  const warnings: string[] = [];
  if (!expiryDate) {
    warnings.push(
      "Could not detect the card expiry (MM/YY). On numberless cards, try adding the back side or enter it manually."
    );
  }
  if (!idLast4) {
    warnings.push(
      "Could not detect the last 4 digits of the card. You can enter them manually."
    );
  }
  if (
    typeof context.confidence === "number" &&
    context.confidence > 0 &&
    context.confidence < 55
  ) {
    warnings.push(
      "OCR image quality was low (embossed or reflective cards can be tricky). Double-check all fields before saving."
    );
  }

  return {
    documentType: "payment_card",
    title,
    categoryId: category?.id ?? null,
    categoryHint: "Card",
    holderName,
    matchedMemberId: matchedMember?.id ?? null,
    issueDate,
    expiryDate,
    idLast4,
    alternateExpiryDates: Array.from(alternateMap.values()),
    rawText: maskedRawText,
    confidence: context.confidence ?? null,
    warnings,
  };
}
