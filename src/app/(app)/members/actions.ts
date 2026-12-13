"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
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

async function getCallbackUrl(): Promise<string | undefined> {
  const h = await headers();
  const origin = h.get("origin");
  if (origin) {
    return `${origin}/auth/callback`;
  }
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "http";
  return host ? `${proto}://${host}/auth/callback` : undefined;
}

async function inviteEmailViaSupabase(email: string): Promise<string | null> {
  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const redirectTo = await getCallbackUrl();
    const { error } = await supabaseAdmin.auth.admin.inviteUserByEmail(
      email,
      redirectTo ? { redirectTo } : undefined
    );
    if (error) {
      return error.message;
    }
    return null;
  } catch (error) {
    return error instanceof Error
      ? error.message
      : "Failed to send Supabase invitation";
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
      return { ok: false, error: "A member with this email already exists." };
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
    const inviteError = await inviteEmailViaSupabase(data.email);
    if (inviteError) {
      return {
        ok: true,
        message: `Member saved, but invite email failed (${inviteError}).`,
      };
    }
    return {
      ok: true,
      message: `Member added and invitation sent to ${data.email}.`,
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
      return { ok: false, error: "Another member already uses this email." };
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
    const inviteError = await inviteEmailViaSupabase(data.email);
    if (inviteError) {
      return {
        ok: true,
        message: `Member updated, but invite email failed (${inviteError}).`,
      };
    }
    return {
      ok: true,
      message: `Member updated and invitation sent to ${data.email}.`,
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
    return {
      ok: false,
      error: "Add an email address before sending an invite.",
    };
  }
  if (member.authUserId) {
    return {
      ok: false,
      error: "This member has already activated their account.",
    };
  }

  const inviteError = await inviteEmailViaSupabase(member.email);
  if (inviteError) {
    return { ok: false, error: `Could not send invitation: ${inviteError}` };
  }

  return { ok: true, message: `Invitation sent to ${member.email}.` };
}
