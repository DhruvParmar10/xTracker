import { describe, expect, it } from "vitest";
import {
  parseClientEnv,
  parseCronEnv,
  parseDatabaseEnv,
  parseEmailEnv,
  parseOcrEnv,
  parseSeedEnv,
  parseServerEnv,
  parseWhatsAppEnv,
} from "@/lib/env";

const validCoreServerEnv = {
  NODE_ENV: "development",
  DATABASE_URL: "postgresql://postgres:postgres@localhost:54322/postgres",
  NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
  SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
  CRON_SECRET: "cron-secret",
  RESEND_API_KEY: "re_test_123",
  EMAIL_FROM: "Family Tracker <reminders@example.com>",
};

describe("env validation", () => {
  it("parses valid core server env with defaults", () => {
    const env = parseServerEnv(validCoreServerEnv);
    expect(env.APP_TIMEZONE).toBe("Asia/Kolkata");
    expect(env.DRY_RUN_NOTIFICATIONS).toBe(true);
  });

  it("parses DRY_RUN_NOTIFICATIONS=false when provided", () => {
    const env = parseServerEnv({
      ...validCoreServerEnv,
      DRY_RUN_NOTIFICATIONS: "false",
    });
    expect(env.DRY_RUN_NOTIFICATIONS).toBe(false);
  });

  it("requires explicit DRY_RUN_NOTIFICATIONS in production", () => {
    expect(() =>
      parseServerEnv({
        ...validCoreServerEnv,
        NODE_ENV: "production",
      })
    ).toThrow(/DRY_RUN_NOTIFICATIONS/);
  });

  it("rejects invalid APP_TIMEZONE", () => {
    expect(() =>
      parseServerEnv({
        ...validCoreServerEnv,
        APP_TIMEZONE: "Not/A_Zone",
      })
    ).toThrow(/APP_TIMEZONE/);
  });

  it("rejects missing required server variables", () => {
    expect(() => parseServerEnv({ NODE_ENV: "development" })).toThrow(
      /Invalid server environment configuration/
    );
  });

  it("validates client env with anon or publishable key", () => {
    const anonEnv = parseClientEnv({
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
    });
    expect(anonEnv.NEXT_PUBLIC_SUPABASE_URL).toBe(
      "https://example.supabase.co"
    );
    expect(anonEnv.supabasePublicKey).toBe("anon-key");

    const publishableEnv = parseClientEnv({
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_123",
    });
    expect(publishableEnv.supabasePublicKey).toBe("sb_publishable_123");

    expect(() =>
      parseClientEnv({
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      })
    ).toThrow(/NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
  });

  it("rejects non-URL NEXT_PUBLIC_SUPABASE_URL", () => {
    expect(() =>
      parseClientEnv({
        NEXT_PUBLIC_SUPABASE_URL: "not-a-url",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
      })
    ).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
  });

  it("validates database, WhatsApp, OCR, and Seed feature schemas", () => {
    expect(
      parseDatabaseEnv({
        DATABASE_URL: "postgresql://postgres:postgres@localhost:54322/postgres",
      }).DATABASE_URL
    ).toContain("postgresql://");

    expect(
      parseWhatsAppEnv({
        WHATSAPP_ACCESS_TOKEN: "token",
        WHATSAPP_PHONE_NUMBER_ID: "12345",
        WHATSAPP_APP_SECRET: "secret",
        WHATSAPP_WEBHOOK_VERIFY_TOKEN: "verify",
        WHATSAPP_API_VERSION: "v21.0",
      }).WHATSAPP_API_VERSION
    ).toBe("v21.0");

    expect(
      parseOcrEnv({
        ANTHROPIC_API_KEY: "sk-ant-test",
        ANTHROPIC_MODEL: "claude-sonnet-4-5",
      }).ANTHROPIC_MODEL
    ).toBe("claude-sonnet-4-5");

    expect(
      parseSeedEnv({
        SEED_ADMIN_EMAIL: "admin@example.com",
        SEED_ADMIN_NAME: "Admin",
      }).SEED_ADMIN_EMAIL
    ).toBe("admin@example.com");

    expect(
      parseCronEnv({
        NODE_ENV: "development",
        CRON_SECRET: "secret-123",
      })
    ).toMatchObject({
      CRON_SECRET: "secret-123",
      APP_TIMEZONE: "Asia/Kolkata",
      DRY_RUN_NOTIFICATIONS: true,
    });

    expect(
      parseEmailEnv({
        NODE_ENV: "development",
      }).DRY_RUN_NOTIFICATIONS
    ).toBe(true);

    expect(() =>
      parseEmailEnv({
        NODE_ENV: "production",
        DRY_RUN_NOTIFICATIONS: "false",
      })
    ).toThrow(/RESEND_API_KEY/);

    expect(
      parseEmailEnv({
        NODE_ENV: "production",
        DRY_RUN_NOTIFICATIONS: "false",
        GMAIL_USER: "family@gmail.com",
        GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop",
      })
    ).toMatchObject({
      provider: "gmail",
      DRY_RUN_NOTIFICATIONS: false,
      GMAIL_USER: "family@gmail.com",
    });

    expect(() =>
      parseEmailEnv({
        NODE_ENV: "production",
        DRY_RUN_NOTIFICATIONS: "false",
        EMAIL_PROVIDER: "gmail",
        GMAIL_USER: "family@gmail.com",
      })
    ).toThrow(/GMAIL_APP_PASSWORD/);
  });
});
