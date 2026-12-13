import type { Member } from "@/db/schema";

export type AccessCheckResult =
  | { ok: true; member: Member }
  | { ok: false; reason: "unauthenticated" | "forbidden" };

/** Pure access check for member authentication and optional admin role requirement. */
export function checkMemberAccess(
  member: Member | null,
  requiredRole: "member" | "admin" = "member"
): AccessCheckResult {
  if (!member) {
    return { ok: false, reason: "unauthenticated" };
  }
  if (requiredRole === "admin" && member.role !== "admin") {
    return { ok: false, reason: "forbidden" };
  }
  return { ok: true, member };
}
