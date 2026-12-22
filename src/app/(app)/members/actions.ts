"use server";

import { eq, sql } from "drizzle-orm";
import { updateTag } from "next/cache";
import { z } from "zod";
import { getDb, items, members } from "@/db";
import { requireAdminOrThrow, requireMemberOrThrow } from "@/lib/auth";
import { HOUSEHOLD_CACHE_TAGS } from "@/lib/cache-tags";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  memberFormSchema,
  type MemberFormValues,
} from "@/lib/validations/member";

export type ActionResult =
  { ok: true; message: string } | { ok: false; error: string };

async function preRegisterGmailForOAuth(email: string): Promise<string | null> {
  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { error } = await supabaseAdmin.auth.admin.createUser({
      email,
      email_confirm: true,
    });
    if (error && !error.message.toLowerCase().includes("already")) {
      return error.message;
    }
    return null;
  } catch (error) {
    return error instanceof Error
      ? error.message
      : "Failed to pre-register Gmail account";
  }
}

export async function createMemberAction(
  input: MemberFormValues
): Promise<ActionResult> {
  await requireAdminOrThrow();

  const parsed = memberFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid member details",
    };
  }

  const data = parsed.data;
  const db = getDb();

  if (data.email) {
    const [existing] = await db
      .select({ id: members.id })
      .from(members)
      .where(sql`lower(${members.email}) = ${data.email}`)
      .limit(1);

    if (existing) {
      return { ok: false, error: "A member with this Gmail already exists." };
    }
  }

  const [maxRow] = await db
    .select({
      maxOrder: sql<number>`coalesce(max(${members.sortOrder}), 0)::int`,
    })
    .from(members);

  await db.insert(members).values({
    name: data.name,
    email: data.email,
    whatsappNumber: data.whatsappNumber,
    role: data.role,
    hasAlertsEnabled: data.hasAlertsEnabled,
    sortOrder: (maxRow?.maxOrder ?? 0) + 1,
  });

  updateTag(HOUSEHOLD_CACHE_TAGS.members);

  if (data.sendInvite && data.email) {
    const oauthError = await preRegisterGmailForOAuth(data.email);
    if (oauthError) {
      return {
        ok: true,
        message: `Member saved, but OAuth pre-registration failed (${oauthError}).`,
      };
    }
    return {
      ok: true,
      message: `Member added. ${data.email} can now sign in with Google.`,
    };
  }

  return { ok: true, message: "Member added." };
}

export async function updateMemberAction(
  memberId: string,
  input: MemberFormValues
): Promise<ActionResult> {
  const currentAdmin = await requireAdminOrThrow();

  if (!z.uuid().safeParse(memberId).success) {
    return { ok: false, error: "Invalid member id." };
  }

  const parsed = memberFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid member details",
    };
  }

  const data = parsed.data;
  if (memberId === currentAdmin.id && data.role !== "admin") {
    return { ok: false, error: "You cannot remove your own admin role." };
  }

  const db = getDb();

  if (data.email) {
    const [existing] = await db
      .select({ id: members.id })
      .from(members)
      .where(sql`lower(${members.email}) = ${data.email}`)
      .limit(1);

    if (existing && existing.id !== memberId) {
      return { ok: false, error: "Another member already uses this Gmail." };
    }
  }

  const [updated] = await db
    .update(members)
    .set({
      name: data.name,
      email: data.email,
      whatsappNumber: data.whatsappNumber,
      role: data.role,
      hasAlertsEnabled: data.hasAlertsEnabled,
    })
    .where(eq(members.id, memberId))
    .returning({ id: members.id });

  if (!updated) {
    return { ok: false, error: "Member not found." };
  }

  updateTag(HOUSEHOLD_CACHE_TAGS.members);

  if (data.sendInvite && data.email) {
    const oauthError = await preRegisterGmailForOAuth(data.email);
    if (oauthError) {
      return {
        ok: true,
        message: `Member updated, but OAuth pre-registration failed (${oauthError}).`,
      };
    }
    return {
      ok: true,
      message: `Member updated. ${data.email} can now sign in with Google.`,
    };
  }

  return { ok: true, message: "Member updated." };
}

export async function sendMemberInviteAction(
  memberId: string
): Promise<ActionResult> {
  await requireAdminOrThrow();

  if (!z.uuid().safeParse(memberId).success) {
    return { ok: false, error: "Invalid member id." };
  }

  const db = getDb();
  const [member] = await db
    .select({
      id: members.id,
      email: members.email,
      authUserId: members.authUserId,
    })
    .from(members)
    .where(eq(members.id, memberId))
    .limit(1);

  if (!member) {
    return { ok: false, error: "Member not found." };
  }
  if (!member.email) {
    return { ok: false, error: "Add a @gmail.com address first." };
  }
  if (member.authUserId) {
    return {
      ok: false,
      error: "This member has already signed in with Google.",
    };
  }

  const oauthError = await preRegisterGmailForOAuth(member.email);
  if (oauthError) {
    return { ok: false, error: `Could not pre-register Gmail: ${oauthError}` };
  }

  return {
    ok: true,
    message: `${member.email} is ready to sign in with Google.`,
  };
}

async function deleteSupabaseAuthUser(
  authUserId: string
): Promise<string | null> {
  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { error } = await supabaseAdmin.auth.admin.deleteUser(authUserId);
    if (error && !error.message.toLowerCase().includes("not found")) {
      return error.message;
    }
    return null;
  } catch (error) {
    return error instanceof Error
      ? error.message
      : "Failed to remove Supabase auth user";
  }
}

export async function deleteMemberAction(
  memberId: string
): Promise<ActionResult> {
  const currentAdmin = await requireAdminOrThrow();

  if (!z.uuid().safeParse(memberId).success) {
    return { ok: false, error: "Invalid member id." };
  }

  if (memberId === currentAdmin.id) {
    return {
      ok: false,
      error: "You cannot delete your own account while signed in.",
    };
  }

  const db = getDb();
  const [member] = await db
    .select({
      id: members.id,
      name: members.name,
      authUserId: members.authUserId,
    })
    .from(members)
    .where(eq(members.id, memberId))
    .limit(1);

  if (!member) {
    return { ok: false, error: "Member not found." };
  }

  const [owned] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(items)
    .where(eq(items.ownerMemberId, memberId));

  const ownedCount = owned?.count ?? 0;
  if (ownedCount > 0) {
    return {
      ok: false,
      error: `Cannot delete ${member.name} because they own ${ownedCount} item${ownedCount === 1 ? "" : "s"}. Reassign or delete those items first.`,
    };
  }

  try {
    const [deleted] = await db
      .delete(members)
      .where(eq(members.id, memberId))
      .returning({ id: members.id });

    if (!deleted) {
      return { ok: false, error: "Member not found." };
    }
  } catch (error) {
    const pgCode =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : null;
    if (pgCode === "23503") {
      return {
        ok: false,
        error: `Cannot delete ${member.name} because they still own items. Reassign or delete those items first.`,
      };
    }
    throw error;
  }

  updateTag(HOUSEHOLD_CACHE_TAGS.members);
  updateTag(HOUSEHOLD_CACHE_TAGS.items);

  if (member.authUserId) {
    const authError = await deleteSupabaseAuthUser(member.authUserId);
    if (authError) {
      return {
        ok: true,
        message: `Deleted "${member.name}", but Supabase auth cleanup failed (${authError}).`,
      };
    }
  }

  return { ok: true, message: `Deleted "${member.name}".` };
}

const reorderMembersSchema = z
  .array(z.uuid("Invalid member id"))
  .min(1, "No members to reorder")
  .transform((ids) => Array.from(new Set(ids)));

export async function reorderMembersAction(
  memberIds: string[]
): Promise<ActionResult> {
  await requireMemberOrThrow();

  const parsed = reorderMembersSchema.safeParse(memberIds);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid member order",
    };
  }

  const orderedIds = parsed.data;
  const db = getDb();

  await db.transaction(async (tx) => {
    for (let i = 0; i < orderedIds.length; i += 1) {
      await tx
        .update(members)
        .set({ sortOrder: i + 1 })
        .where(eq(members.id, orderedIds[i]));
    }
  });

  updateTag(HOUSEHOLD_CACHE_TAGS.members);
  updateTag(HOUSEHOLD_CACHE_TAGS.items);

  return { ok: true, message: "Saved row order." };
}
