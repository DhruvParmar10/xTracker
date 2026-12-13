export const APP_ROUTE_PREFIXES = [
  "/dashboard",
  "/items",
  "/members",
  "/categories",
] as const;

/** Return true if pathname belongs to the authenticated `(app)` route group. */
export function isProtectedAppPath(pathname: string): boolean {
  return APP_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

/** Normalize an email address for case-insensitive matching. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Allow only same-origin relative redirect paths; fall back to `/dashboard`. */
export function sanitizeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) {
    return "/dashboard";
  }
  return next;
}
