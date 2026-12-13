import type { EmailOtpType } from "@supabase/supabase-js";
import { eq, sql } from "drizzle-orm";
import { revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { getDb, members } from "@/db";
import { HOUSEHOLD_CACHE_TAGS } from "@/lib/cache-tags";
import {
  normalizeEmail,
  resolveMemberSignIn,
  sanitizeNextPath,
} from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function redirectToLogin(origin: string, errorCode: string) {
  const url = new URL("/login", origin);
  url.searchParams.set("error", errorCode);
  return NextResponse.redirect(url);
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const oauthError = searchParams.get("error");
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const nextPath = sanitizeNextPath(searchParams.get("next"));

  if (oauthError) {
    return redirectToLogin(origin, "auth_failed");
  }

  const supabase = await createSupabaseServerClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      return redirectToLogin(origin, "auth_failed");
    }
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });
    if (error) {
      return redirectToLogin(origin, "auth_failed");
    }
  } else {
    return redirectToLogin(origin, "auth_failed");
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    await supabase.auth.signOut();
    return redirectToLogin(origin, "auth_failed");
  }

  const normalized = user.email ? normalizeEmail(user.email) : null;
  const db = getDb();

  const existingMember = normalized
    ? ((
        await db
          .select({ id: members.id, authUserId: members.authUserId })
          .from(members)
          .where(sql`lower(${members.email}) = ${normalized}`)
          .limit(1)
      )[0] ?? null)
    : null;

  const resolution = resolveMemberSignIn({
    authUserId: user.id,
    email: user.email,
    member: existingMember,
  });

  if (!resolution.ok) {
    await supabase.auth.signOut();
    return redirectToLogin(origin, resolution.errorCode);
  }

  if (resolution.shouldLinkAuthUserId) {
    await db
      .update(members)
      .set({ authUserId: user.id })
      .where(eq(members.id, resolution.memberId));
    revalidateTag(HOUSEHOLD_CACHE_TAGS.members, { expire: 0 });
  }

  return NextResponse.redirect(new URL(nextPath, origin));
}
