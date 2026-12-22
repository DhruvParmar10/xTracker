import { z } from "zod";
import { isValidIsoDate, normalizeDateInputToIso } from "@/lib/dates";
import { normalizeOffsets } from "@/lib/validations/category";

export const ID_LAST4_REGEX = /^[A-Za-z0-9]{1,4}$/;

export const PAYMENT_FREQUENCIES = [
  "one_time",
  "yearly",
  "half_yearly",
  "quarterly",
  "monthly",
] as const;

export type PaymentFrequency = (typeof PAYMENT_FREQUENCIES)[number];

export const PAYMENT_FREQUENCY_LABELS: Record<PaymentFrequency, string> = {
  one_time: "One-time / expiry",
  yearly: "Yearly",
  half_yearly: "Half-yearly",
  quarterly: "Quarterly",
  monthly: "Monthly",
};

const optionalAmountSchema = z.preprocess(
  (value) => {
    if (value === null || value === undefined) return null;
    if (typeof value === "string") {
      const cleaned = value.trim().replaceAll(",", "");
      if (cleaned === "") return null;
      return Number(cleaned);
    }
    return value;
  },
  z
    .number({ message: "Enter a valid amount in ₹" })
    .finite("Enter a valid amount in ₹")
    .positive("Amount must be greater than 0")
    .max(9_999_999_999.99, "Amount is too large")
    .transform((n) => Math.round(n * 100) / 100)
    .nullable()
);

const optionalDateSchema = z.preprocess((value) => {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (trimmed === "") return null;
  return normalizeDateInputToIso(trimmed) ?? trimmed;
}, z.string().refine(isValidIsoDate, "Use DD-MM-YYYY with a valid calendar date").nullable());

function makeRequiredDateSchema(requiredMessage: string) {
  return z
    .string()
    .trim()
    .min(1, requiredMessage)
    .transform((value) => normalizeDateInputToIso(value) ?? value)
    .refine(isValidIsoDate, "Use DD-MM-YYYY with a valid calendar date");
}

const optionalIdLast4Schema = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? null : value),
  z
    .string()
    .trim()
    .refine(
      (value) => ID_LAST4_REGEX.test(value),
      "Store only the last 1–4 alphanumeric characters (never full ID numbers)"
    )
    .nullable()
);

const optionalCategoryIdSchema = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? null : value),
  z.uuid("Choose a valid category").nullable()
);

const optionalNotesSchema = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? null : value),
  z
    .string()
    .trim()
    .max(2000, "Notes must be 2000 characters or less")
    .nullable()
);

const optionalOffsetsOverrideSchema = z
  .union([z.string(), z.array(z.number()), z.null(), z.undefined()])
  .transform((value) => {
    if (value === null || value === undefined) {
      return null;
    }
    if (typeof value === "string" && value.trim() === "") {
      return null;
    }
    if (Array.isArray(value) && value.length === 0) {
      return null;
    }
    const normalized = normalizeOffsets(value);
    return normalized.length > 0 ? normalized : ("invalid" as const);
  })
  .refine(
    (value): value is number[] | null => value !== "invalid",
    "Offsets override must be comma-separated whole days between 1 and 3650"
  );

export const itemFormSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Title is required")
      .max(160, "Title is too long"),
    ownerMemberId: z.uuid("Choose an owner"),
    categoryId: optionalCategoryIdSchema,
    idLast4: optionalIdLast4Schema,
    issueDate: optionalDateSchema,
    lastPremiumDueDate: optionalDateSchema.default(null),
    expiryDate: makeRequiredDateSchema("Expiry date is required"),
    amount: optionalAmountSchema.default(null),
    paymentFrequency: z.enum(PAYMENT_FREQUENCIES).default("one_time"),
    offsetsOverride: optionalOffsetsOverrideSchema,
    notes: optionalNotesSchema,
    watcherMemberIds: z
      .array(z.uuid("Invalid watcher"))
      .default([])
      .transform((ids) => Array.from(new Set(ids))),
  })
  .superRefine((data, ctx) => {
    if (data.issueDate && data.expiryDate < data.issueDate) {
      ctx.addIssue({
        code: "custom",
        path: ["expiryDate"],
        message: "Expiry date must be on or after the issue date",
      });
    }
    if (
      data.lastPremiumDueDate &&
      data.issueDate &&
      data.lastPremiumDueDate < data.issueDate
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["lastPremiumDueDate"],
        message: "Last premium due date must be on or after the issue date",
      });
    }
    if (data.lastPremiumDueDate && data.lastPremiumDueDate > data.expiryDate) {
      ctx.addIssue({
        code: "custom",
        path: ["lastPremiumDueDate"],
        message: "Last premium due date must be on or before the maturity date",
      });
    }
  });

export const renewItemSchema = z.object({
  itemId: z.uuid("Invalid item"),
  newExpiry: makeRequiredDateSchema("New expiry date is required"),
});

/** Validate that the renewed expiry date is strictly after the current expiry date. */
export function isRenewalAfterOldExpiry(
  oldExpiry: string,
  newExpiry: string
): boolean {
  return (
    isValidIsoDate(oldExpiry) &&
    isValidIsoDate(newExpiry) &&
    newExpiry > oldExpiry
  );
}

export type ItemFormValues = z.input<typeof itemFormSchema>;
export type ParsedItemInput = z.output<typeof itemFormSchema>;
export type RenewItemValues = z.input<typeof renewItemSchema>;
