"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb, members } from "@/db";
import { requireAdminOrThrow } from "@/lib/auth";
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

  await db.insert(members).values({
    name: data.name,
    email: data.email,
    whatsappNumber: data.whatsappNumber,
    role: data.role,
    hasAlertsEnabled: data.hasAlertsEnabled,
  });

  revalidatePath("/members");
  revalidatePath("/items");
  revalidatePath("/dashboard");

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

  revalidatePath("/members");
  revalidatePath("/items");
  revalidatePath("/dashboard");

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
