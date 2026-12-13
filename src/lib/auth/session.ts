import { eq } from "drizzle-orm";
import { cacheLife, cacheTag, io } from "next/cache";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb, members, type Member } from "@/db";
import { HOUSEHOLD_CACHE_TAGS } from "@/lib/cache-tags";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { checkMemberAccess } from "./guards";

export class UnauthorizedError extends Error {
  constructor(message = "Authentication required") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends Error {
  constructor(message = "Admin role required") {
    super(message);
    this.name = "ForbiddenError";
  }
}

async function getCachedMemberByAuthUserId(
  authUserId: string
): Promise<Member | null> {
  "use cache";
  cacheLife("days");
  cacheTag(HOUSEHOLD_CACHE_TAGS.members);

  const db = getDb();
  const [member] = await db
    .select()
    .from(members)
    .where(eq(members.authUserId, authUserId))
    .limit(1);

  return member ?? null;
}

/**
 * Look up the currently signed-in household member via Supabase Auth + `members.auth_user_id`.
 * Memoized per request with `React.cache` so `(app)/layout.tsx` and child pages share one lookup.
 * Returns `null` if unauthenticated or not linked to an invited member row.
 */
export const getCurrentMember = cache(async (): Promise<Member | null> => {
  await io();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  const authUserId = data?.claims?.sub;

  if (error || typeof authUserId !== "string" || authUserId.length === 0) {
    return null;
  }

  return getCachedMemberByAuthUserId(authUserId);
});

/**
 * Require a signed-in household member. Redirects to `/login` when signed out
 * or when the Supabase user is not linked to an invited member.
 */
export async function requireMember(): Promise<Member> {
  const member = await getCurrentMember();
  const access = checkMemberAccess(member, "member");
  if (!access.ok) {
    redirect("/login");
  }
  return access.member;
}

/**
 * Require a signed-in admin member. Redirects to `/login` when signed out and
 * to `/dashboard` when signed in as a non-admin member.
 */
export async function requireAdmin(): Promise<Member> {
  const member = await getCurrentMember();
  const access = checkMemberAccess(member, "admin");
  if (!access.ok) {
    if (access.reason === "unauthenticated") {
      redirect("/login");
    }
    redirect("/dashboard");
  }
  return access.member;
}

/**
 * Strict guard for Route Handlers / Server Actions requiring a signed-in member.
 */
export async function requireMemberOrThrow(): Promise<Member> {
  const member = await getCurrentMember();
  const access = checkMemberAccess(member, "member");
  if (!access.ok) {
    throw new UnauthorizedError();
  }
  return access.member;
}

/**
 * Strict guard for Route Handlers / API endpoints where throwing is preferred over redirecting.
 */
export async function requireAdminOrThrow(): Promise<Member> {
  const member = await getCurrentMember();
  const access = checkMemberAccess(member, "admin");
  if (!access.ok) {
    if (access.reason === "unauthenticated") {
      throw new UnauthorizedError();
    }
    throw new ForbiddenError();
  }
  return access.member;
}
