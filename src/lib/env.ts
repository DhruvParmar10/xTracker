import { z } from "zod";

function isValidTimeZone(timeZone: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone });
    return true;
  } catch {
    return false;
  }
}

const optionalNonEmpty = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim() === "" ? undefined : value,
  z.string().min(1).optional()
);

const optionalEmailProvider = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim() === ""
      ? undefined
      : typeof value === "string"
        ? value.trim().toLowerCase()
        : value,
  z.enum(["gmail", "resend"]).optional()
);

function resolveEmailProvider(data: {
  EMAIL_PROVIDER?: "gmail" | "resend";
  GMAIL_USER?: string;
  GMAIL_APP_PASSWORD?: string;
}): "gmail" | "resend" {
  if (data.EMAIL_PROVIDER) {
    return data.EMAIL_PROVIDER;
  }
  if (data.GMAIL_USER || data.GMAIL_APP_PASSWORD) {
    return "gmail";
  }
  return "resend";
}

export const clientEnvSchema = z
  .object({
    NEXT_PUBLIC_SUPABASE_URL: z.url(),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: optionalNonEmpty,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: optionalNonEmpty,
  })
  .superRefine((data, ctx) => {
    if (
      !data.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY &&
      !data.NEXT_PUBLIC_SUPABASE_ANON_KEY
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["NEXT_PUBLIC_SUPABASE_ANON_KEY"],
        message:
          "Either NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY is required",
      });
    }
  })
  .transform((data) => ({
    ...data,
    supabasePublicKey: (data.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
      data.NEXT_PUBLIC_SUPABASE_ANON_KEY) as string,
  }));

export const serverEnvSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    DATABASE_URL: z.string().min(1),
    NEXT_PUBLIC_SUPABASE_URL: z.url(),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: optionalNonEmpty,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: optionalNonEmpty,
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
    CRON_SECRET: z.string().min(1),
    EMAIL_PROVIDER: optionalEmailProvider,
    GMAIL_USER: optionalNonEmpty,
    GMAIL_APP_PASSWORD: optionalNonEmpty,
    RESEND_API_KEY: optionalNonEmpty,
    EMAIL_FROM: optionalNonEmpty,
    APP_TIMEZONE: z
      .string()
      .min(1)
      .default("Asia/Kolkata")
      .refine(isValidTimeZone, "APP_TIMEZONE must be a valid IANA time zone"),
    DRY_RUN_NOTIFICATIONS: z.enum(["true", "false"]).optional(),
    WHATSAPP_ACCESS_TOKEN: optionalNonEmpty,
    WHATSAPP_PHONE_NUMBER_ID: optionalNonEmpty,
    WHATSAPP_APP_SECRET: optionalNonEmpty,
    WHATSAPP_WEBHOOK_VERIFY_TOKEN: optionalNonEmpty,
    WHATSAPP_API_VERSION: optionalNonEmpty,
    ANTHROPIC_API_KEY: optionalNonEmpty,
    ANTHROPIC_MODEL: optionalNonEmpty,
    SEED_ADMIN_EMAIL: optionalNonEmpty,
    SEED_ADMIN_NAME: optionalNonEmpty,
  })
  .superRefine((data, ctx) => {
    if (
      !data.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY &&
      !data.NEXT_PUBLIC_SUPABASE_ANON_KEY
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["NEXT_PUBLIC_SUPABASE_ANON_KEY"],
        message:
          "Either NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY is required",
      });
    }
    if (
      data.NODE_ENV === "production" &&
      data.DRY_RUN_NOTIFICATIONS === undefined
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["DRY_RUN_NOTIFICATIONS"],
        message:
          'DRY_RUN_NOTIFICATIONS must be explicitly "true" or "false" in production',
      });
    }
    const provider = resolveEmailProvider(data);
    if (provider === "gmail") {
      if (!data.GMAIL_USER) {
        ctx.addIssue({
          code: "custom",
          path: ["GMAIL_USER"],
          message: "GMAIL_USER is required when using Gmail SMTP",
        });
      }
      if (!data.GMAIL_APP_PASSWORD) {
        ctx.addIssue({
          code: "custom",
          path: ["GMAIL_APP_PASSWORD"],
          message: "GMAIL_APP_PASSWORD is required when using Gmail SMTP",
        });
      }
    } else {
      if (!data.RESEND_API_KEY) {
        ctx.addIssue({
          code: "custom",
          path: ["RESEND_API_KEY"],
          message: "RESEND_API_KEY is required when using Resend",
        });
      }
      if (!data.EMAIL_FROM) {
        ctx.addIssue({
          code: "custom",
          path: ["EMAIL_FROM"],
          message: "EMAIL_FROM is required when using Resend",
        });
      }
    }
  })
  .transform((data) => ({
    ...data,
    emailProvider: resolveEmailProvider(data),
    supabasePublicKey: (data.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
      data.NEXT_PUBLIC_SUPABASE_ANON_KEY) as string,
    DRY_RUN_NOTIFICATIONS:
      data.DRY_RUN_NOTIFICATIONS !== undefined
        ? data.DRY_RUN_NOTIFICATIONS === "true"
        : data.NODE_ENV !== "production",
  }));

export const databaseEnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
});

export const supabaseAdminEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
});

export const cronEnvSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    CRON_SECRET: z.string().min(1),
    APP_TIMEZONE: z
      .string()
      .min(1)
      .default("Asia/Kolkata")
      .refine(isValidTimeZone, "APP_TIMEZONE must be a valid IANA time zone"),
    DRY_RUN_NOTIFICATIONS: z.enum(["true", "false"]).optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.NODE_ENV === "production" &&
      data.DRY_RUN_NOTIFICATIONS === undefined
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["DRY_RUN_NOTIFICATIONS"],
        message:
          'DRY_RUN_NOTIFICATIONS must be explicitly "true" or "false" in production',
      });
    }
  })
  .transform((data) => ({
    ...data,
    DRY_RUN_NOTIFICATIONS:
      data.DRY_RUN_NOTIFICATIONS !== undefined
        ? data.DRY_RUN_NOTIFICATIONS === "true"
        : data.NODE_ENV !== "production",
  }));

export const emailEnvSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    EMAIL_PROVIDER: optionalEmailProvider,
    GMAIL_USER: optionalNonEmpty,
    GMAIL_APP_PASSWORD: optionalNonEmpty,
    RESEND_API_KEY: optionalNonEmpty,
    EMAIL_FROM: optionalNonEmpty,
    DRY_RUN_NOTIFICATIONS: z.enum(["true", "false"]).optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.NODE_ENV === "production" &&
      data.DRY_RUN_NOTIFICATIONS === undefined
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["DRY_RUN_NOTIFICATIONS"],
        message:
          'DRY_RUN_NOTIFICATIONS must be explicitly "true" or "false" in production',
      });
    }
    const dryRun =
      data.DRY_RUN_NOTIFICATIONS !== undefined
        ? data.DRY_RUN_NOTIFICATIONS === "true"
        : data.NODE_ENV !== "production";
    const provider = resolveEmailProvider(data);
    if (!dryRun) {
      if (provider === "gmail") {
        if (!data.GMAIL_USER) {
          ctx.addIssue({
            code: "custom",
            path: ["GMAIL_USER"],
            message:
              "GMAIL_USER is required when using Gmail SMTP and DRY_RUN_NOTIFICATIONS is false",
          });
        } else if (!z.email().safeParse(data.GMAIL_USER).success) {
          ctx.addIssue({
            code: "custom",
            path: ["GMAIL_USER"],
            message: "GMAIL_USER must be a valid email address",
          });
        }
        if (!data.GMAIL_APP_PASSWORD) {
          ctx.addIssue({
            code: "custom",
            path: ["GMAIL_APP_PASSWORD"],
            message:
              "GMAIL_APP_PASSWORD is required when using Gmail SMTP and DRY_RUN_NOTIFICATIONS is false",
          });
        }
      } else {
        if (!data.RESEND_API_KEY) {
          ctx.addIssue({
            code: "custom",
            path: ["RESEND_API_KEY"],
            message:
              "RESEND_API_KEY is required when using Resend and DRY_RUN_NOTIFICATIONS is false",
          });
        }
        if (!data.EMAIL_FROM) {
          ctx.addIssue({
            code: "custom",
            path: ["EMAIL_FROM"],
            message:
              "EMAIL_FROM is required when using Resend and DRY_RUN_NOTIFICATIONS is false",
          });
        }
      }
    }
  })
  .transform((data) => ({
    ...data,
    provider: resolveEmailProvider(data),
    DRY_RUN_NOTIFICATIONS:
      data.DRY_RUN_NOTIFICATIONS !== undefined
        ? data.DRY_RUN_NOTIFICATIONS === "true"
        : data.NODE_ENV !== "production",
  }));

export const whatsappEnvSchema = z.object({
  WHATSAPP_ACCESS_TOKEN: z.string().min(1),
  WHATSAPP_PHONE_NUMBER_ID: z.string().min(1),
  WHATSAPP_APP_SECRET: z.string().min(1),
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: z.string().min(1),
  WHATSAPP_API_VERSION: z.string().min(1),
});

export const ocrEnvSchema = z.object({
  ANTHROPIC_API_KEY: z.string().min(1),
  ANTHROPIC_MODEL: z.string().min(1),
});

export const seedEnvSchema = z.object({
  SEED_ADMIN_EMAIL: z.email(),
  SEED_ADMIN_NAME: z.string().min(1),
});

export type ClientEnv = z.infer<typeof clientEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;
export type DatabaseEnv = z.infer<typeof databaseEnvSchema>;
export type SupabaseAdminEnv = z.infer<typeof supabaseAdminEnvSchema>;
export type CronEnv = z.infer<typeof cronEnvSchema>;
export type EmailEnv = z.infer<typeof emailEnvSchema>;
export type WhatsAppEnv = z.infer<typeof whatsappEnvSchema>;
export type OcrEnv = z.infer<typeof ocrEnvSchema>;
export type SeedEnv = z.infer<typeof seedEnvSchema>;

function formatZodError(scope: string, error: z.ZodError): Error {
  const details = error.issues
    .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
    .join("; ");
  return new Error(`Invalid ${scope} environment configuration: ${details}`);
}

/** Validate client-exposed NEXT_PUBLIC_* environment variables. */
export function parseClientEnv(
  raw: Record<string, string | undefined>
): ClientEnv {
  const result = clientEnvSchema.safeParse(raw);
  if (!result.success) {
    throw formatZodError("client", result.error);
  }
  return result.data;
}

/** Validate core server environment variables. */
export function parseServerEnv(
  raw: Record<string, string | undefined>
): ServerEnv {
  const result = serverEnvSchema.safeParse(raw);
  if (!result.success) {
    throw formatZodError("server", result.error);
  }
  return result.data;
}

/** Validate database connection string environment variable. */
export function parseDatabaseEnv(
  raw: Record<string, string | undefined>
): DatabaseEnv {
  const result = databaseEnvSchema.safeParse(raw);
  if (!result.success) {
    throw formatZodError("database", result.error);
  }
  return result.data;
}

/** Validate Supabase admin (service role) environment variables. */
export function parseSupabaseAdminEnv(
  raw: Record<string, string | undefined>
): SupabaseAdminEnv {
  const result = supabaseAdminEnvSchema.safeParse(raw);
  if (!result.success) {
    throw formatZodError("Supabase admin", result.error);
  }
  return result.data;
}

/** Validate cron and timezone environment variables. */
export function parseCronEnv(raw: Record<string, string | undefined>): CronEnv {
  const result = cronEnvSchema.safeParse(raw);
  if (!result.success) {
    throw formatZodError("cron", result.error);
  }
  return result.data;
}

/** Validate email sender environment variables (requires Resend keys when dry-run is false). */
export function parseEmailEnv(
  raw: Record<string, string | undefined>
): EmailEnv {
  const result = emailEnvSchema.safeParse(raw);
  if (!result.success) {
    throw formatZodError("email", result.error);
  }
  return result.data;
}

/** Validate Meta WhatsApp Cloud API environment variables. */
export function parseWhatsAppEnv(
  raw: Record<string, string | undefined>
): WhatsAppEnv {
  const result = whatsappEnvSchema.safeParse(raw);
  if (!result.success) {
    throw formatZodError("WhatsApp", result.error);
  }
  return result.data;
}

/** Validate Anthropic OCR environment variables. */
export function parseOcrEnv(raw: Record<string, string | undefined>): OcrEnv {
  const result = ocrEnvSchema.safeParse(raw);
  if (!result.success) {
    throw formatZodError("OCR", result.error);
  }
  return result.data;
}

/** Validate seed script environment variables. */
export function parseSeedEnv(raw: Record<string, string | undefined>): SeedEnv {
  const result = seedEnvSchema.safeParse(raw);
  if (!result.success) {
    throw formatZodError("seed", result.error);
  }
  return result.data;
}

/** Load and validate client environment variables from process.env (static keys for Next.js bundling). */
export function getClientEnv(): ClientEnv {
  return parseClientEnv({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
}

/** Load and validate core server environment variables from process.env. */
export function getServerEnv(): ServerEnv {
  return parseServerEnv(process.env);
}

/** Load and validate database connection environment variables from process.env. */
export function getDatabaseEnv(): DatabaseEnv {
  return parseDatabaseEnv(process.env);
}

/** Load and validate Supabase admin environment variables from process.env. */
export function getSupabaseAdminEnv(): SupabaseAdminEnv {
  return parseSupabaseAdminEnv(process.env);
}

/** Load and validate cron environment variables from process.env. */
export function getCronEnv(): CronEnv {
  return parseCronEnv(process.env);
}

/** Load and validate email environment variables from process.env. */
export function getEmailEnv(): EmailEnv {
  return parseEmailEnv(process.env);
}

/** Load and validate WhatsApp environment variables from process.env. */
export function getWhatsAppEnv(): WhatsAppEnv {
  return parseWhatsAppEnv(process.env);
}

/** Load and validate OCR environment variables from process.env. */
export function getOcrEnv(): OcrEnv {
  return parseOcrEnv(process.env);
}

/** Load and validate seed script environment variables from process.env. */
export function getSeedEnv(): SeedEnv {
  return parseSeedEnv(process.env);
}
