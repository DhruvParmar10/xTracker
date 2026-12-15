/**
 * Build a consistent, scannable item title following `<Owner> · <Type> · ••<Last4>`.
 * Omits any missing segment cleanly and truncates safely within the 160-char DB/schema limit.
 */
export function buildItemTitle(input: {
  ownerName?: string | null;
  typeLabel?: string | null;
  idLast4?: string | null;
}): string {
  const owner = input.ownerName?.trim() || "";
  const type = input.typeLabel?.trim() || "";
  const last4 = input.idLast4?.trim().toUpperCase() || "";

  const parts: string[] = [];
  if (owner) parts.push(owner);
  if (type) parts.push(type);
  if (last4) parts.push(`••${last4}`);

  const joined = parts.join(" · ");
  return joined.length <= 160 ? joined : joined.slice(0, 160).trim();
}

/**
 * Strip trailing `••1234` reference suffixes before embedding an item title
 * in outbound reminder emails (Rule 6: never include ID digits in messages).
 */
export function stripIdSuffixForNotification(title: string): string {
  return title
    .replace(/\s*[·\-—]\s*••[A-Za-z0-9]{1,4}\b/g, "")
    .replace(/\s*\(••[A-Za-z0-9]{1,4}\)/g, "")
    .trim();
}
