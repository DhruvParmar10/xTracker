"use server";

import { eq, sql } from "drizzle-orm";
import { updateTag } from "next/cache";
import { z } from "zod";
import { categories, getDb } from "@/db";
import { requireAdminOrThrow } from "@/lib/auth";
import { HOUSEHOLD_CACHE_TAGS } from "@/lib/cache-tags";
import {
  categorySchema,
  type CategoryFormValues,
} from "@/lib/validations/category";

export type CategoryActionResult =
  { ok: true; message: string } | { ok: false; error: string };

export async function createCategoryAction(
  input: CategoryFormValues
): Promise<CategoryActionResult> {
  await requireAdminOrThrow();

  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid category details",
    };
  }

  const db = getDb();
  const [existing] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(sql`lower(${categories.name}) = ${parsed.data.name.toLowerCase()}`)
    .limit(1);

  if (existing) {
    return { ok: false, error: "A category with this name already exists." };
  }

  await db.insert(categories).values({
    name: parsed.data.name,
    icon: parsed.data.icon,
    defaultOffsets: parsed.data.defaultOffsets,
  });

  updateTag(HOUSEHOLD_CACHE_TAGS.categories);
  updateTag(HOUSEHOLD_CACHE_TAGS.items);

  return { ok: true, message: `Category "${parsed.data.name}" created.` };
}

export async function updateCategoryAction(
  categoryId: string,
  input: CategoryFormValues
): Promise<CategoryActionResult> {
  await requireAdminOrThrow();

  if (!z.uuid().safeParse(categoryId).success) {
    return { ok: false, error: "Invalid category id." };
  }

  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid category details",
    };
  }

  const db = getDb();
  const [existing] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(sql`lower(${categories.name}) = ${parsed.data.name.toLowerCase()}`)
    .limit(1);

  if (existing && existing.id !== categoryId) {
    return { ok: false, error: "Another category already uses this name." };
  }

  const [updated] = await db
    .update(categories)
    .set({
      name: parsed.data.name,
      icon: parsed.data.icon,
      defaultOffsets: parsed.data.defaultOffsets,
    })
    .where(eq(categories.id, categoryId))
    .returning({ id: categories.id });

  if (!updated) {
    return { ok: false, error: "Category not found." };
  }

  updateTag(HOUSEHOLD_CACHE_TAGS.categories);
  updateTag(HOUSEHOLD_CACHE_TAGS.items);

  return { ok: true, message: `Category "${parsed.data.name}" updated.` };
}

export async function deleteCategoryAction(
  categoryId: string
): Promise<CategoryActionResult> {
  await requireAdminOrThrow();

  if (!z.uuid().safeParse(categoryId).success) {
    return { ok: false, error: "Invalid category id." };
  }

  const db = getDb();
  const [deleted] = await db
    .delete(categories)
    .where(eq(categories.id, categoryId))
    .returning({ name: categories.name });

  if (!deleted) {
    return { ok: false, error: "Category not found." };
  }

  updateTag(HOUSEHOLD_CACHE_TAGS.categories);
  updateTag(HOUSEHOLD_CACHE_TAGS.items);

  return {
    ok: true,
    message: `Category "${deleted.name}" deleted. Existing items keep their details with no category.`,
  };
}
