import type { CategoryOption, MemberOption } from "@/lib/items/queries";

const HONORIFIC_TOKENS = new Set([
  "mr",
  "mrs",
  "ms",
  "miss",
  "dr",
  "shri",
  "smt",
  "kumari",
]);

/** Tokenize a person's name into lowercase alphanumeric words, ignoring honorifics. */
export function tokenizePersonName(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 0 && !HONORIFIC_TOKENS.has(token));
}

/**
 * Fuzzy-match a scanned cardholder name against household members.
 * Returns null if no clear unique match is found so the caller can safely fall back.
 */
export function matchMemberByName(
  scannedName: string | null | undefined,
  members: MemberOption[]
): MemberOption | null {
  if (!scannedName) {
    return null;
  }

  const scannedTokens = tokenizePersonName(scannedName);
  if (scannedTokens.length === 0) {
    return null;
  }
  const scannedNormalized = scannedTokens.join(" ");
  const scannedTokenSet = new Set(scannedTokens);

  let bestMember: MemberOption | null = null;
  let bestScore = 0;
  let isTie = false;

  for (const member of members) {
    const memberTokens = tokenizePersonName(member.name);
    if (memberTokens.length === 0) {
      continue;
    }

    const memberNormalized = memberTokens.join(" ");
    if (memberNormalized === scannedNormalized) {
      return member;
    }

    let matchedCount = 0;
    for (const token of memberTokens) {
      if (scannedTokenSet.has(token)) {
        matchedCount += 1;
        continue;
      }
      // Allow minor OCR 1-char typo or prefix match for longer first/last names.
      if (
        token.length >= 4 &&
        scannedTokens.some((st) => st.startsWith(token) || token.startsWith(st))
      ) {
        matchedCount += 0.8;
      }
    }

    if (matchedCount === 0) {
      continue;
    }

    // Score prefers higher coverage of the member's name tokens, plus total tokens matched.
    const coverage = matchedCount / memberTokens.length;
    const score = coverage * 10 + matchedCount;

    if (score > bestScore) {
      bestScore = score;
      bestMember = member;
      isTie = false;
    } else if (Math.abs(score - bestScore) < 0.001) {
      isTie = true;
    }
  }

  // Require at least a solid single-token or multi-token match without a tie.
  if (!bestMember || isTie || bestScore < 5) {
    return null;
  }

  return bestMember;
}

/** Match a category by hint (e.g. "Driving licence") with spelling tolerance. */
export function matchCategoryByHint(
  categories: CategoryOption[],
  hint: string | null
): CategoryOption | null {
  if (!hint) {
    return null;
  }

  const normalizedHint = hint.trim().toLowerCase();
  const exact = categories.find(
    (category) => category.name.trim().toLowerCase() === normalizedHint
  );
  if (exact) {
    return exact;
  }

  if (/licen[cs]e|driving/i.test(normalizedHint)) {
    return (
      categories.find((category) =>
        /driving|licen[cs]e/i.test(category.name)
      ) ?? null
    );
  }

  if (/passport/i.test(normalizedHint)) {
    return (
      categories.find((category) => /passport/i.test(category.name)) ?? null
    );
  }

  if (/card|credit|debit/i.test(normalizedHint)) {
    return (
      categories.find((category) =>
        /\b(?:credit|debit|payment|bank)?\s*cards?\b/i.test(category.name)
      ) ??
      categories.find(
        (category) => category.name.trim().toLowerCase() === "other"
      ) ??
      null
    );
  }

  return null;
}

/** Convert an ALL-CAPS or messy OCR name into clean Title Case for item titles. */
export function toTitleCaseName(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}
