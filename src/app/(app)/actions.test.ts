import { beforeEach, describe, expect, it, vi } from "vitest";
import { refreshTabDataAction, type RefreshScope } from "@/app/(app)/actions";
import { HOUSEHOLD_CACHE_TAGS } from "@/lib/cache-tags";

const { requireAdminOrThrowMock, requireMemberOrThrowMock, updateTagMock } =
  vi.hoisted(() => ({
    requireAdminOrThrowMock: vi.fn(),
    requireMemberOrThrowMock: vi.fn(),
    updateTagMock: vi.fn(),
  }));

vi.mock("@/lib/auth", () => ({
  requireAdminOrThrow: requireAdminOrThrowMock,
  requireMemberOrThrow: requireMemberOrThrowMock,
}));

vi.mock("next/cache", () => ({
  updateTag: updateTagMock,
}));

describe("refreshTabDataAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireMemberOrThrowMock.mockResolvedValue({
      id: "11111111-1111-4111-8111-111111111111",
      role: "member",
    });
    requireAdminOrThrowMock.mockResolvedValue({
      id: "11111111-1111-4111-8111-111111111111",
      role: "admin",
    });
  });

  it("rejects invalid refresh scopes without invalidating cache tags", async () => {
    const result = await refreshTabDataAction("unknown" as RefreshScope);

    expect(result).toEqual({ ok: false, error: "Invalid refresh scope." });
    expect(requireMemberOrThrowMock).toHaveBeenCalledOnce();
    expect(updateTagMock).not.toHaveBeenCalled();
  });

  it("revalidates items, members, and categories for dashboard", async () => {
    const result = await refreshTabDataAction("dashboard");

    expect(result).toEqual({ ok: true, message: "Dashboard refreshed." });
    expect(requireMemberOrThrowMock).toHaveBeenCalledOnce();
    expect(requireAdminOrThrowMock).not.toHaveBeenCalled();
    expect(updateTagMock).toHaveBeenCalledWith(HOUSEHOLD_CACHE_TAGS.items);
    expect(updateTagMock).toHaveBeenCalledWith(HOUSEHOLD_CACHE_TAGS.members);
    expect(updateTagMock).toHaveBeenCalledWith(HOUSEHOLD_CACHE_TAGS.categories);
    expect(updateTagMock).toHaveBeenCalledTimes(3);
  });

  it("revalidates items, members, and categories for items", async () => {
    const result = await refreshTabDataAction("items");

    expect(result).toEqual({ ok: true, message: "Items refreshed." });
    expect(requireMemberOrThrowMock).toHaveBeenCalledOnce();
    expect(requireAdminOrThrowMock).not.toHaveBeenCalled();
    expect(updateTagMock).toHaveBeenCalledWith(HOUSEHOLD_CACHE_TAGS.items);
    expect(updateTagMock).toHaveBeenCalledWith(HOUSEHOLD_CACHE_TAGS.members);
    expect(updateTagMock).toHaveBeenCalledWith(HOUSEHOLD_CACHE_TAGS.categories);
    expect(updateTagMock).toHaveBeenCalledTimes(3);
  });

  it("requires admin and revalidates members tag for members", async () => {
    const result = await refreshTabDataAction("members");

    expect(result).toEqual({ ok: true, message: "Members refreshed." });
    expect(requireMemberOrThrowMock).toHaveBeenCalledOnce();
    expect(requireAdminOrThrowMock).toHaveBeenCalledOnce();
    expect(updateTagMock).toHaveBeenCalledWith(HOUSEHOLD_CACHE_TAGS.members);
    expect(updateTagMock).toHaveBeenCalledTimes(1);
  });

  it("requires admin and revalidates categories and items tags for categories", async () => {
    const result = await refreshTabDataAction("categories");

    expect(result).toEqual({ ok: true, message: "Categories refreshed." });
    expect(requireMemberOrThrowMock).toHaveBeenCalledOnce();
    expect(requireAdminOrThrowMock).toHaveBeenCalledOnce();
    expect(updateTagMock).toHaveBeenCalledWith(HOUSEHOLD_CACHE_TAGS.categories);
    expect(updateTagMock).toHaveBeenCalledWith(HOUSEHOLD_CACHE_TAGS.items);
    expect(updateTagMock).toHaveBeenCalledTimes(2);
  });

  it("does not invalidate tags when admin guard throws", async () => {
    requireAdminOrThrowMock.mockRejectedValueOnce(new Error("Forbidden"));

    await expect(refreshTabDataAction("members")).rejects.toThrow("Forbidden");
    expect(updateTagMock).not.toHaveBeenCalled();
  });
});
