import { isGmailAddress } from "./paths";

export type MemberSignInCandidate = {
  id: string;
  authUserId: string | null;
};

export type MemberSignInResolution =
  | {
      ok: true;
      memberId: string;
      shouldLinkAuthUserId: boolean;
    }
  | {
      ok: false;
      errorCode:
        "missing_email" | "gmail_required" | "not_invited" | "auth_mismatch";
    };

/**
 * Decide whether a Supabase-authenticated user is permitted to sign in based
 * on the Gmail restriction and household `members` invite table, and whether
 * `auth_user_id` must be linked.
 */
export function resolveMemberSignIn(input: {
  authUserId: string;
  email: string | null | undefined;
  member: MemberSignInCandidate | null;
}): MemberSignInResolution {
  if (!input.email || input.email.trim() === "") {
    return { ok: false, errorCode: "missing_email" };
  }

  if (!isGmailAddress(input.email)) {
    return { ok: false, errorCode: "gmail_required" };
  }

  if (!input.member) {
    return { ok: false, errorCode: "not_invited" };
  }

  if (
    input.member.authUserId !== null &&
    input.member.authUserId !== input.authUserId
  ) {
    return { ok: false, errorCode: "auth_mismatch" };
  }

  return {
    ok: true,
    memberId: input.member.id,
    shouldLinkAuthUserId: input.member.authUserId === null,
  };
}
