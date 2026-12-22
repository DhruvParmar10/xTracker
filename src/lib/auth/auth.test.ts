import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import {
  checkMemberAccess,
  isGmailAddress,
  isProtectedAppPath,
  normalizeEmail,
  resolveMemberSignIn,
  sanitizeNextPath,
} from "@/lib/auth";
import { updateSession } from "@/lib/supabase/proxy";
import type { Member } from "@/db/schema";

const baseMember: Member = {
  id: "11111111-1111-1111-1111-111111111111",
  authUserId: "22222222-2222-2222-2222-222222222222",
  name: "Test User",
  whatsappNumber: null,
  email: "user@example.com",
  role: "member",
  hasAlertsEnabled: true,
  sortOrder: 0,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

describe("auth path helpers", () => {
  it("detects protected (app) routes accurately", () => {
    expect(isProtectedAppPath("/dashboard")).toBe(true);
    expect(isProtectedAppPath("/dashboard/overview")).toBe(true);
    expect(isProtectedAppPath("/items")).toBe(true);
    expect(isProtectedAppPath("/items/123")).toBe(true);
    expect(isProtectedAppPath("/members")).toBe(true);
    expect(isProtectedAppPath("/categories")).toBe(true);

    expect(isProtectedAppPath("/")).toBe(false);
    expect(isProtectedAppPath("/login")).toBe(false);
    expect(isProtectedAppPath("/auth/callback")).toBe(false);
    expect(isProtectedAppPath("/items-public")).toBe(false);
  });

  it("normalizes email, checks Gmail addresses, and sanitizes next redirect paths", () => {
    expect(normalizeEmail("  User@Gmail.COM ")).toBe("user@gmail.com");
    expect(isGmailAddress("User@Gmail.COM")).toBe(true);
    expect(isGmailAddress("user@googlemail.com")).toBe(true);
    expect(isGmailAddress("user@yahoo.com")).toBe(false);
    expect(sanitizeNextPath("/items")).toBe("/items");
    expect(sanitizeNextPath("//evil.com")).toBe("/dashboard");
    expect(sanitizeNextPath("https://evil.com")).toBe("/dashboard");
    expect(sanitizeNextPath(null)).toBe("/dashboard");
  });
});

describe("resolveMemberSignIn", () => {
  it("rejects missing email", () => {
    expect(
      resolveMemberSignIn({ authUserId: "auth-1", email: null, member: null })
    ).toEqual({ ok: false, errorCode: "missing_email" });
  });

  it("rejects non-Gmail addresses", () => {
    expect(
      resolveMemberSignIn({
        authUserId: "auth-1",
        email: "stranger@yahoo.com",
        member: { id: "mem-1", authUserId: null },
      })
    ).toEqual({ ok: false, errorCode: "gmail_required" });
  });

  it("rejects uninvited Gmail", () => {
    expect(
      resolveMemberSignIn({
        authUserId: "auth-1",
        email: "stranger@gmail.com",
        member: null,
      })
    ).toEqual({ ok: false, errorCode: "not_invited" });
  });

  it("links auth_user_id on first sign-in when null", () => {
    expect(
      resolveMemberSignIn({
        authUserId: "auth-1",
        email: "invited@gmail.com",
        member: { id: "mem-1", authUserId: null },
      })
    ).toEqual({ ok: true, memberId: "mem-1", shouldLinkAuthUserId: true });
  });

  it("allows sign-in without relinking when auth_user_id already matches", () => {
    expect(
      resolveMemberSignIn({
        authUserId: "auth-1",
        email: "invited@gmail.com",
        member: { id: "mem-1", authUserId: "auth-1" },
      })
    ).toEqual({ ok: true, memberId: "mem-1", shouldLinkAuthUserId: false });
  });

  it("rejects when member is already linked to a different auth user", () => {
    expect(
      resolveMemberSignIn({
        authUserId: "auth-2",
        email: "invited@gmail.com",
        member: { id: "mem-1", authUserId: "auth-1" },
      })
    ).toEqual({ ok: false, errorCode: "auth_mismatch" });
  });
});

describe("checkMemberAccess", () => {
  it("returns unauthenticated when member is null", () => {
    expect(checkMemberAccess(null, "member")).toEqual({
      ok: false,
      reason: "unauthenticated",
    });
  });

  it("allows member role for member routes and blocks for admin routes", () => {
    expect(checkMemberAccess(baseMember, "member")).toEqual({
      ok: true,
      member: baseMember,
    });
    expect(checkMemberAccess(baseMember, "admin")).toEqual({
      ok: false,
      reason: "forbidden",
    });
  });

  it("allows admin role for admin routes", () => {
    const adminMember: Member = { ...baseMember, role: "admin" };
    expect(checkMemberAccess(adminMember, "admin")).toEqual({
      ok: true,
      member: adminMember,
    });
  });
});

describe("updateSession proxy", () => {
  it("redirects unauthenticated (app) routes to /login", async () => {
    const req = new NextRequest("http://localhost:3000/dashboard");
    const res = await updateSession(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "http://localhost:3000/login?next=%2Fdashboard"
    );
  });

  it("allows public routes without redirecting", async () => {
    const req = new NextRequest("http://localhost:3000/login");
    const res = await updateSession(req);
    expect(res.status).toBe(200);
  });
});
