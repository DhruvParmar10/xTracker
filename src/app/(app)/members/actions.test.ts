import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  deleteMemberAction,
  reorderMembersAction,
} from "@/app/(app)/members/actions";
import { HOUSEHOLD_CACHE_TAGS } from "@/lib/cache-tags";

const {
  requireAdminOrThrowMock,
  requireMemberOrThrowMock,
  updateTagMock,
  getDbMock,
  deleteUserMock,
} = vi.hoisted(() => ({
  requireAdminOrThrowMock: vi.fn(),
  requireMemberOrThrowMock: vi.fn(),
  updateTagMock: vi.fn(),
  getDbMock: vi.fn(),
  deleteUserMock: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  requireAdminOrThrow: requireAdminOrThrowMock,
  requireMemberOrThrow: requireMemberOrThrowMock,
}));

vi.mock("next/cache", () => ({
  updateTag: updateTagMock,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    auth: {
      admin: {
        deleteUser: deleteUserMock,
      },
    },
  }),
}));

vi.mock("@/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/db")>();
  return {
    ...actual,
    getDb: getDbMock,
  };
});

const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const TARGET_ID = "22222222-2222-4222-8222-222222222222";
const AUTH_USER_ID = "33333333-3333-4333-8333-333333333333";

function mockDbSelects({
  memberRow,
  ownedCount,
  deleteReturning = [{ id: TARGET_ID }],
}: {
  memberRow: { id: string; name: string; authUserId: string | null } | null;
  ownedCount: number;
  deleteReturning?: Array<{ id: string }>;
}) {
  const limitMock = vi.fn().mockResolvedValue(memberRow ? [memberRow] : []);
  const memberWhereMock = vi.fn(() => ({ limit: limitMock }));

  const countWhereMock = vi.fn().mockResolvedValue([{ count: ownedCount }]);

  let selectCall = 0;
  const selectMock = vi.fn(() => ({
    from: vi.fn(() => {
      selectCall += 1;
      if (selectCall === 1) {
        return { where: memberWhereMock };
      }
      return { where: countWhereMock };
    }),
  }));

  const returningMock = vi.fn().mockResolvedValue(deleteReturning);
  const deleteWhereMock = vi.fn(() => ({ returning: returningMock }));
  const deleteMock = vi.fn(() => ({ where: deleteWhereMock }));

  getDbMock.mockReturnValue({
    select: selectMock,
    delete: deleteMock,
  });
}

describe("deleteMemberAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireAdminOrThrowMock.mockResolvedValue({ id: ADMIN_ID });
    deleteUserMock.mockResolvedValue({ error: null });
  });

  it("rejects invalid UUIDs", async () => {
    const result = await deleteMemberAction("bad-id");
    expect(result).toEqual({ ok: false, error: "Invalid member id." });
    expect(getDbMock).not.toHaveBeenCalled();
  });

  it("blocks deleting the currently signed-in admin", async () => {
    const result = await deleteMemberAction(ADMIN_ID);
    expect(result).toEqual({
      ok: false,
      error: "You cannot delete your own account while signed in.",
    });
    expect(getDbMock).not.toHaveBeenCalled();
  });

  it("blocks deleting a member who still owns items", async () => {
    mockDbSelects({
      memberRow: { id: TARGET_ID, name: "Riya", authUserId: null },
      ownedCount: 2,
    });

    const result = await deleteMemberAction(TARGET_ID);
    expect(result).toEqual({
      ok: false,
      error:
        "Cannot delete Riya because they own 2 items. Reassign or delete those items first.",
    });
    expect(updateTagMock).not.toHaveBeenCalled();
  });

  it("deletes member without owned items, cleans up auth user, and revalidates caches", async () => {
    mockDbSelects({
      memberRow: { id: TARGET_ID, name: "Riya", authUserId: AUTH_USER_ID },
      ownedCount: 0,
    });

    const result = await deleteMemberAction(TARGET_ID);
    expect(result).toEqual({ ok: true, message: 'Deleted "Riya".' });
    expect(deleteUserMock).toHaveBeenCalledWith(AUTH_USER_ID);
    expect(updateTagMock).toHaveBeenCalledWith(HOUSEHOLD_CACHE_TAGS.members);
    expect(updateTagMock).toHaveBeenCalledWith(HOUSEHOLD_CACHE_TAGS.items);
  });
});

describe("reorderMembersAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireMemberOrThrowMock.mockResolvedValue({ id: ADMIN_ID });
  });

  it("rejects empty or invalid member id arrays", async () => {
    expect(await reorderMembersAction([])).toEqual({
      ok: false,
      error: "No members to reorder",
    });
    expect(await reorderMembersAction(["not-a-uuid"])).toEqual({
      ok: false,
      error: "Invalid member id",
    });
    expect(getDbMock).not.toHaveBeenCalled();
  });

  it("updates sortOrder sequentially in a transaction and revalidates caches", async () => {
    const whereMock = vi.fn().mockResolvedValue(undefined);
    const setMock = vi.fn(() => ({ where: whereMock }));
    const updateMock = vi.fn(() => ({ set: setMock }));
    const transactionMock = vi.fn(
      async (fn: (tx: { update: typeof updateMock }) => Promise<void>) =>
        fn({ update: updateMock })
    );
    getDbMock.mockReturnValue({ transaction: transactionMock });

    const result = await reorderMembersAction([TARGET_ID, ADMIN_ID, TARGET_ID]);

    expect(result).toEqual({ ok: true, message: "Saved row order." });
    expect(requireMemberOrThrowMock).toHaveBeenCalledOnce();
    expect(setMock).toHaveBeenNthCalledWith(1, { sortOrder: 1 });
    expect(setMock).toHaveBeenNthCalledWith(2, { sortOrder: 2 });
    expect(setMock).toHaveBeenCalledTimes(2);
    expect(updateTagMock).toHaveBeenCalledWith(HOUSEHOLD_CACHE_TAGS.members);
    expect(updateTagMock).toHaveBeenCalledWith(HOUSEHOLD_CACHE_TAGS.items);
  });
});
