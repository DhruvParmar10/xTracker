import { buildItemTitle } from "@/lib/items/title";
import { ID_LAST4_REGEX } from "@/lib/validations/item";
import { extractDatesFromText } from "./dates";
import { matchMemberByName, toTitleCaseName } from "./match-member";
import type {
  OcrAlternateDate,
  OcrExtractedFields,
  OcrParseContext,
} from "./types";

const GENERIC_ID_LINE_RE =
  /(?:policy|passport|id|ref|certificate|document|card|number|no\.?)(?:[ \t]*(?:no\.?|num|number|#))?[ \t]*[:.\-#][ \t]*([A-Z0-9][A-Z0-9\-\/ \t]{4,24})/gi;

function extractGenericIdLast4(rawText: string): string | null {
  GENERIC_ID_LINE_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = GENERIC_ID_LINE_RE.exec(rawText)) !== null) {
    const cleaned = (match[1] ?? "").replace(/[^A-Za-z0-9]/g, "");
    const digitCount = (cleaned.match(/\d/g) ?? []).length;
    if (cleaned.length >= 6 && digitCount >= 3) {
      const last4 = cleaned.slice(-4).toUpperCase();
      if (ID_LAST4_REGEX.test(last4)) {
        return last4;
      }
    }
  }
  return null;
}

function extractGenericName(rawText: string): string | null {
  const match =
    /\b(?:holder\s*)?name\s*[:\-]\s*([A-Za-z][A-Za-z\s.]{2,50})/i.exec(rawText);
  if (!match?.[1]) {
    return null;
  }
  const cleaned = match[1]
    .replace(/[^A-Za-z\s.]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length >= 3 ? toTitleCaseName(cleaned) : null;
}

/** Generic fallback parser for non-DL documents (extracts dates, holder name, and ID last 4). */
export function parseGenericDocumentOcr(
  rawText: string,
  context: OcrParseContext
): OcrExtractedFields {
  const matches = extractDatesFromText(rawText);
  const holderName = extractGenericName(rawText);
  const matchedMember = matchMemberByName(holderName, context.members);
  const idLast4 = extractGenericIdLast4(rawText);

  let issueDate: string | null = null;
  let expiryDate: string | null = null;
  const alternateMap = new Map<string, OcrAlternateDate>();

  for (const m of matches) {
    const prefix = m.lineText.slice(0, m.columnIndex).toLowerCase();
    if (/\b(?:dob|birth)\b/.test(prefix)) {
      continue;
    }
    if (
      !expiryDate &&
      /\b(?:expir|valid\s*(?:till|upto|until|to)|due\s*date|maturity)\b/.test(
        prefix
      )
    ) {
      expiryDate = m.isoDate;
      continue;
    }
    if (
      !issueDate &&
      /\b(?:issue|issued|valid\s*from|start|commence)\b/.test(prefix)
    ) {
      issueDate = m.isoDate;
      continue;
    }
    if (!alternateMap.has(m.isoDate)) {
      alternateMap.set(m.isoDate, { date: m.isoDate, label: "Detected date" });
    }
  }

  if (!expiryDate && alternateMap.size > 0) {
    const sorted = Array.from(alternateMap.keys()).sort();
    expiryDate = sorted[sorted.length - 1] ?? null;
    if (expiryDate) {
      alternateMap.delete(expiryDate);
    }
    if (!issueDate && sorted.length >= 2) {
      issueDate = sorted[0] ?? null;
      if (issueDate) {
        alternateMap.delete(issueDate);
      }
    }
  }

  const warnings: string[] = [];
  if (!expiryDate) {
    warnings.push(
      "No expiry date was detected automatically. Please fill it in manually."
    );
  }

  const ownerDisplayName = matchedMember?.name ?? holderName;
  const title =
    ownerDisplayName || idLast4
      ? buildItemTitle({
          ownerName: ownerDisplayName,
          typeLabel: "Document",
          idLast4,
        })
      : "";

  return {
    documentType: "generic",
    title,
    categoryId: null,
    categoryHint: null,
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
