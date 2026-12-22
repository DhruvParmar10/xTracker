"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { requireAdminOrThrow, requireMemberOrThrow } from "@/lib/auth";
import { HOUSEHOLD_CACHE_TAGS } from "@/lib/cache-tags";

const refreshScopeSchema = z.enum([
  "dashboard",
  "items",
  "members",
  "categories",
]);

export type RefreshScope = z.infer<typeof refreshScopeSchema>;

export type RefreshActionResult =
  { ok: true; message: string } | { ok: false; error: string };

export async function refreshTabDataAction(
  scope: RefreshScope
): Promise<RefreshActionResult> {
  await requireMemberOrThrow();

  const parsed = refreshScopeSchema.safeParse(scope);
  if (!parsed.success) {
    return { ok: false, error: "Invalid refresh scope." };
  }

  switch (parsed.data) {
    case "dashboard":
      updateTag(HOUSEHOLD_CACHE_TAGS.items);
      updateTag(HOUSEHOLD_CACHE_TAGS.members);
      updateTag(HOUSEHOLD_CACHE_TAGS.categories);
      return { ok: true, message: "Dashboard refreshed." };
    case "items":
      updateTag(HOUSEHOLD_CACHE_TAGS.items);
      updateTag(HOUSEHOLD_CACHE_TAGS.members);
      updateTag(HOUSEHOLD_CACHE_TAGS.categories);
      return { ok: true, message: "Items refreshed." };
    case "members":
      await requireAdminOrThrow();
      updateTag(HOUSEHOLD_CACHE_TAGS.members);
      return { ok: true, message: "Members refreshed." };
    case "categories":
      await requireAdminOrThrow();
      updateTag(HOUSEHOLD_CACHE_TAGS.categories);
      updateTag(HOUSEHOLD_CACHE_TAGS.items);
      return { ok: true, message: "Categories refreshed." };
  }
}
