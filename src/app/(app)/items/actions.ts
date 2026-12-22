"use server";

import { eq } from "drizzle-orm";
import { updateTag } from "next/cache";
import { z } from "zod";
import { getDb, items, itemWatchers, renewals } from "@/db";
import { requireAdminOrThrow, requireMemberOrThrow } from "@/lib/auth";
import { HOUSEHOLD_CACHE_TAGS } from "@/lib/cache-tags";
import { formatDisplayDate } from "@/lib/dates";
import { CSV_MAX_ROWS } from "@/lib/items/csv-import";
import {
  isRenewalAfterOldExpiry,
  itemFormSchema,
  renewItemSchema,
  type ItemFormValues,
  type ParsedItemInput,
  type RenewItemValues,
} from "@/lib/validations/item";

export type ItemActionResult =
  { ok: true; message: string } | { ok: false; error: string };

function revalidateItemViews() {
  updateTag(HOUSEHOLD_CACHE_TAGS.items);
  updateTag(HOUSEHOLD_CACHE_TAGS.categories);
}

export async function createItemAction(
  input: ItemFormValues
): Promise<ItemActionResult> {
  await requireMemberOrThrow();

  const parsed = itemFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid item details",
    };
  }

  const data = parsed.data;
  const db = getDb();

  await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(items)
      .values({
        title: data.title,
        ownerMemberId: data.ownerMemberId,
        categoryId: data.categoryId,
        idLast4: data.idLast4,
        issueDate: data.issueDate,
        lastPremiumDueDate: data.lastPremiumDueDate,
        expiryDate: data.expiryDate,
        amount: data.amount !== null ? data.amount.toFixed(2) : null,
        paymentFrequency: data.paymentFrequency,
        offsetsOverride: data.offsetsOverride,
        notes: data.notes,
      })
      .returning({ id: items.id });

    if (data.watcherMemberIds.length > 0) {
      await tx.insert(itemWatchers).values(
        data.watcherMemberIds.map((memberId) => ({
          itemId: inserted.id,
          memberId,
        }))
      );
    }
  });

  revalidateItemViews();
  return { ok: true, message: `Added "${data.title}".` };
}

export async function updateItemAction(
  itemId: string,
  input: ItemFormValues
): Promise<ItemActionResult> {
  await requireMemberOrThrow();

  if (!z.uuid().safeParse(itemId).success) {
    return { ok: false, error: "Invalid item id." };
  }

  const parsed = itemFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid item details",
    };
  }

  const data = parsed.data;
  const db = getDb();

  const found = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(items)
      .set({
        title: data.title,
        ownerMemberId: data.ownerMemberId,
        categoryId: data.categoryId,
        idLast4: data.idLast4,
        issueDate: data.issueDate,
        lastPremiumDueDate: data.lastPremiumDueDate,
        expiryDate: data.expiryDate,
        amount: data.amount !== null ? data.amount.toFixed(2) : null,
        paymentFrequency: data.paymentFrequency,
        offsetsOverride: data.offsetsOverride,
        notes: data.notes,
      })
      .where(eq(items.id, itemId))
      .returning({ id: items.id });

    if (!updated) {
      return false;
    }

    await tx.delete(itemWatchers).where(eq(itemWatchers.itemId, itemId));

    if (data.watcherMemberIds.length > 0) {
      await tx.insert(itemWatchers).values(
        data.watcherMemberIds.map((memberId) => ({
          itemId,
          memberId,
        }))
      );
    }

    return true;
  });

  if (!found) {
    return { ok: false, error: "Item not found." };
  }

  revalidateItemViews();
  return { ok: true, message: `Updated "${data.title}".` };
}

export async function renewItemAction(
  input: RenewItemValues
): Promise<ItemActionResult> {
  await requireMemberOrThrow();

  const parsed = renewItemSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid renewal details",
    };
  }

  const { itemId, newExpiry } = parsed.data;
  const db = getDb();

  const outcome = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: items.id,
        title: items.title,
        expiryDate: items.expiryDate,
      })
      .from(items)
      .where(eq(items.id, itemId))
      .limit(1);

    if (!existing) {
      return { ok: false as const, error: "Item not found." };
    }

    if (!isRenewalAfterOldExpiry(existing.expiryDate, newExpiry)) {
      return {
        ok: false as const,
        error: `New expiry date must be after ${formatDisplayDate(existing.expiryDate)}.`,
      };
    }

    await tx.insert(renewals).values({
      itemId: existing.id,
      oldExpiry: existing.expiryDate,
      newExpiry,
    });

    await tx
      .update(items)
      .set({ expiryDate: newExpiry })
      .where(eq(items.id, existing.id));

    return {
      ok: true as const,
      message: `Renewed "${existing.title}" until ${formatDisplayDate(newExpiry)}.`,
    };
  });

  if (outcome.ok) {
    revalidateItemViews();
  }

  return outcome;
}

export async function deleteItemAction(
  itemId: string
): Promise<ItemActionResult> {
  await requireMemberOrThrow();

  if (!z.uuid().safeParse(itemId).success) {
    return { ok: false, error: "Invalid item id." };
  }

  const db = getDb();
  const [deleted] = await db
    .delete(items)
    .where(eq(items.id, itemId))
    .returning({ title: items.title });

  if (!deleted) {
    return { ok: false, error: "Item not found." };
  }

  revalidateItemViews();
  return { ok: true, message: `Deleted "${deleted.title}".` };
}

export type BulkCreateItemsResult =
  | { ok: true; message: string; importedCount: number }
  | { ok: false; error: string };

export async function bulkCreateItemsAction(
  inputs: ItemFormValues[]
): Promise<BulkCreateItemsResult> {
  await requireMemberOrThrow();

  if (!Array.isArray(inputs) || inputs.length === 0) {
    return { ok: false, error: "Select at least one valid item to import." };
  }

  if (inputs.length > CSV_MAX_ROWS) {
    return {
      ok: false,
      error: `Cannot import more than ${CSV_MAX_ROWS} items at once.`,
    };
  }

  const validated: ParsedItemInput[] = [];
  for (let i = 0; i < inputs.length; i += 1) {
    const parsed = itemFormSchema.safeParse(inputs[i]);
    if (!parsed.success) {
      return {
        ok: false,
        error: `Item ${i + 1}: ${parsed.error.issues[0]?.message ?? "Invalid item details."}`,
      };
    }
    validated.push(parsed.data);
  }

  const db = getDb();

  try {
    await db.transaction(async (tx) => {
      const itemRows = validated.map((data) => ({
        id: crypto.randomUUID(),
        title: data.title,
        ownerMemberId: data.ownerMemberId,
        categoryId: data.categoryId,
        idLast4: data.idLast4,
        issueDate: data.issueDate,
        lastPremiumDueDate: data.lastPremiumDueDate,
        expiryDate: data.expiryDate,
        amount: data.amount !== null ? data.amount.toFixed(2) : null,
        paymentFrequency: data.paymentFrequency,
        offsetsOverride: data.offsetsOverride,
        notes: data.notes,
      }));

      await tx.insert(items).values(itemRows);

      const watcherRows = validated.flatMap((data, index) =>
        data.watcherMemberIds.map((memberId) => ({
          itemId: itemRows[index].id,
          memberId,
        }))
      );

      if (watcherRows.length > 0) {
        await tx.insert(itemWatchers).values(watcherRows);
      }
    });
  } catch {
    return {
      ok: false,
      error:
        "Could not save imported items. Check that all referenced members and categories still exist.",
    };
  }

  revalidateItemViews();
  const count = validated.length;
  return {
    ok: true,
    importedCount: count,
    message: `Imported ${count} item${count === 1 ? "" : "s"}.`,
  };
}

export async function deleteAllItemsAction(): Promise<ItemActionResult> {
  await requireAdminOrThrow();

  if (process.env.NODE_ENV === "production") {
    return {
      ok: false,
      error: "Bulk delete is disabled in production.",
    };
  }

  const db = getDb();
  const deleted = await db.delete(items).returning({ id: items.id });

  revalidateItemViews();
  const count = deleted.length;
  return {
    ok: true,
    message:
      count === 0
        ? "No items to delete."
        : `Deleted all ${count} item${count === 1 ? "" : "s"}.`,
  };
}
