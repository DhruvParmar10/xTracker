import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bulkCreateItemsAction,
  deleteAllItemsAction,
  deleteItemAction,
} from "@/app/(app)/items/actions";
import { HOUSEHOLD_CACHE_TAGS } from "@/lib/cache-tags";
import { CSV_MAX_ROWS } from "@/lib/items/csv-import";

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

describe("bulkCreateItemsAction", () => {
  const validItem = {
    title: "Dhruv · Passport · ••1234",
    ownerMemberId: "11111111-1111-4111-8111-111111111111",
    categoryId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    idLast4: "1234",
    issueDate: "2020-04-15",
    lastPremiumDueDate: "",
    expiryDate: "2030-04-14",
    amount: "",
    paymentFrequency: "one_time" as const,
    offsetsOverride: "60, 30, 7",
    notes: "Sample note",
    watcherMemberIds: ["22222222-2222-4222-8222-222222222222"],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    requireMemberOrThrowMock.mockResolvedValue({
      id: "11111111-1111-4111-8111-111111111111",
    });
  });

  it("rejects empty arrays and arrays exceeding CSV_MAX_ROWS", async () => {
    const emptyRes = await bulkCreateItemsAction([]);
    expect(emptyRes).toEqual({
      ok: false,
      error: "Select at least one valid item to import.",
    });

    const tooMany = Array.from({ length: CSV_MAX_ROWS + 1 }, () => validItem);
    const overflowRes = await bulkCreateItemsAction(tooMany);
    expect(overflowRes).toEqual({
      ok: false,
      error: `Cannot import more than ${CSV_MAX_ROWS} items at once.`,
    });
    expect(getDbMock).not.toHaveBeenCalled();
  });

  it("rejects invalid rows before starting a transaction", async () => {
    const res = await bulkCreateItemsAction([
      validItem,
      { ...validItem, idLast4: "1234567890" },
    ]);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toMatch(/^Item 2:/);
      expect(res.error).not.toContain("1234567890");
    }
    expect(getDbMock).not.toHaveBeenCalled();
  });

  it("inserts items and watchers in a single transaction and invalidates caches", async () => {
    const insertCalls: unknown[] = [];
    const tx = {
      insert: vi.fn(() => ({
        values: vi.fn(async (rows: unknown) => {
          insertCalls.push(rows);
        }),
      })),
    };
    const transactionMock = vi.fn(
      async (callback: (t: typeof tx) => Promise<void>) => callback(tx)
    );
    getDbMock.mockReturnValue({ transaction: transactionMock });

    const res = await bulkCreateItemsAction([
      validItem,
      {
        ...validItem,
        title: "Gym Membership",
        categoryId: "",
        watcherMemberIds: [],
      },
    ]);

    expect(res).toEqual({
      ok: true,
      importedCount: 2,
      message: "Imported 2 items.",
    });
    expect(requireMemberOrThrowMock).toHaveBeenCalledOnce();
    expect(transactionMock).toHaveBeenCalledOnce();
    expect(insertCalls).toHaveLength(2);
    expect(insertCalls[0] as unknown[]).toHaveLength(2);
    expect(insertCalls[1] as unknown[]).toHaveLength(1);
    expect(updateTagMock).toHaveBeenCalledWith(HOUSEHOLD_CACHE_TAGS.items);
    expect(updateTagMock).toHaveBeenCalledWith(HOUSEHOLD_CACHE_TAGS.categories);
  });

  it("returns a safe error message if the database transaction fails", async () => {
    const transactionMock = vi.fn().mockRejectedValue(new Error("FK error"));
    getDbMock.mockReturnValue({ transaction: transactionMock });

    const res = await bulkCreateItemsAction([validItem]);

    expect(res).toEqual({
      ok: false,
      error:
        "Could not save imported items. Check that all referenced members and categories still exist.",
    });
    expect(updateTagMock).not.toHaveBeenCalled();
  });
});
