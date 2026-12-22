import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  deleteAllItemsAction,
  deleteItemAction,
} from "@/app/(app)/items/actions";
import { HOUSEHOLD_CACHE_TAGS } from "@/lib/cache-tags";

const {
  requireAdminOrThrowMock,
  requireMemberOrThrowMock,
  updateTagMock,
  getDbMock,
} = vi.hoisted(() => ({
  requireAdminOrThrowMock: vi.fn(),
  requireMemberOrThrowMock: vi.fn(),
  updateTagMock: vi.fn(),
  getDbMock: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  requireAdminOrThrow: requireAdminOrThrowMock,
  requireMemberOrThrow: requireMemberOrThrowMock,
}));

vi.mock("next/cache", () => ({
  updateTag: updateTagMock,
}));

vi.mock("@/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/db")>();
  return {
    ...actual,
    getDb: getDbMock,
  };
});

describe("deleteItemAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireMemberOrThrowMock.mockResolvedValue({
      id: "11111111-1111-4111-8111-111111111111",
    });
  });

  it("rejects invalid UUIDs", async () => {
    const result = await deleteItemAction("not-a-uuid");
    expect(result).toEqual({ ok: false, error: "Invalid item id." });
    expect(getDbMock).not.toHaveBeenCalled();
  });

  it("returns not found when item does not exist", async () => {
    const returningMock = vi.fn().mockResolvedValue([]);
    const whereMock = vi.fn(() => ({ returning: returningMock }));
    const deleteMock = vi.fn(() => ({ where: whereMock }));
    getDbMock.mockReturnValue({ delete: deleteMock });

    const result = await deleteItemAction(
      "22222222-2222-4222-8222-222222222222"
    );

    expect(result).toEqual({ ok: false, error: "Item not found." });
    expect(updateTagMock).not.toHaveBeenCalled();
  });

  it("deletes item and revalidates items and categories cache tags", async () => {
    const returningMock = vi
      .fn()
      .mockResolvedValue([{ title: "Dhruv's Driving licence" }]);
    const whereMock = vi.fn(() => ({ returning: returningMock }));
    const deleteMock = vi.fn(() => ({ where: whereMock }));
    getDbMock.mockReturnValue({ delete: deleteMock });

    const result = await deleteItemAction(
      "22222222-2222-4222-8222-222222222222"
    );

    expect(result).toEqual({
      ok: true,
      message: 'Deleted "Dhruv\'s Driving licence".',
    });
    expect(updateTagMock).toHaveBeenCalledWith(HOUSEHOLD_CACHE_TAGS.items);
    expect(updateTagMock).toHaveBeenCalledWith(HOUSEHOLD_CACHE_TAGS.categories);
  });
});

describe("deleteAllItemsAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireAdminOrThrowMock.mockResolvedValue({
      id: "11111111-1111-4111-8111-111111111111",
      role: "admin",
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("refuses to run in production", async () => {
    vi.stubEnv("NODE_ENV", "production");

    const result = await deleteAllItemsAction();

    expect(result).toEqual({
      ok: false,
      error: "Bulk delete is disabled in production.",
    });
    expect(getDbMock).not.toHaveBeenCalled();
    expect(updateTagMock).not.toHaveBeenCalled();
  });

  it("deletes all items and revalidates caches outside production", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const returningMock = vi.fn().mockResolvedValue([{ id: "1" }, { id: "2" }]);
    const deleteMock = vi.fn(() => ({ returning: returningMock }));
    getDbMock.mockReturnValue({ delete: deleteMock });

    const result = await deleteAllItemsAction();

    expect(result).toEqual({
      ok: true,
      message: "Deleted all 2 items.",
    });
    expect(requireAdminOrThrowMock).toHaveBeenCalledOnce();
    expect(updateTagMock).toHaveBeenCalledWith(HOUSEHOLD_CACHE_TAGS.items);
    expect(updateTagMock).toHaveBeenCalledWith(HOUSEHOLD_CACHE_TAGS.categories);
  });

  it("handles empty items table cleanly", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const returningMock = vi.fn().mockResolvedValue([]);
    const deleteMock = vi.fn(() => ({ returning: returningMock }));
    getDbMock.mockReturnValue({ delete: deleteMock });

    const result = await deleteAllItemsAction();

    expect(result).toEqual({
      ok: true,
      message: "No items to delete.",
    });
  });
});
