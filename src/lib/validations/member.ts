import { z } from "zod";
import { isGmailAddress, normalizeEmail } from "@/lib/auth/paths";

export const E164_PHONE_REGEX = /^\+[1-9][0-9]{7,14}$/;

const optionalTrimmedString = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? null : value),
  z.string().trim().nullable()
);

export const memberFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Name is required")
      .max(100, "Name is too long"),
    email: optionalTrimmedString
      .refine(
        (value) => value === null || z.email().safeParse(value).success,
        "Enter a valid email address"
      )
      .refine(
        (value) => value === null || isGmailAddress(value),
        "Only @gmail.com addresses can be invited"
      ),
    whatsappNumber: optionalTrimmedString.refine(
      (value) => value === null || E164_PHONE_REGEX.test(value),
      "Use E.164 format, e.g. +919876543210"
    ),
    role: z.enum(["admin", "member"]),
    hasAlertsEnabled: z.boolean(),
    sendInvite: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    if (data.sendInvite && !data.email) {
      ctx.addIssue({
        code: "custom",
        path: ["email"],
        message: "Gmail address is required to allow Google sign-in",
      });
    }
  })
  .transform((data) => ({
    ...data,
    email: data.email ? normalizeEmail(data.email) : null,
  }));

export type MemberFormValues = z.input<typeof memberFormSchema>;
export type ParsedMemberInput = z.output<typeof memberFormSchema>;
