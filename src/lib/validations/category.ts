import { z } from "zod";
import { CATEGORY_ICON_KEYS } from "@/lib/items/category-visuals";

/** Parse a comma-separated string or number array into unique positive day offsets sorted descending. */
export function normalizeOffsets(input: string | number[]): number[] {
  const rawParts = Array.isArray(input)
    ? input.map((n) => String(n))
    : input
        .split(",")
        .map((part) => part.trim())
        .filter((part) => part.length > 0);

  const numbers = rawParts.map((part) => Number(part));
  if (
    numbers.length === 0 ||
    numbers.some((n) => !Number.isInteger(n) || n < 1 || n > 3650)
  ) {
    return [];
  }

  return Array.from(new Set(numbers)).sort((a, b) => b - a);
}

export const offsetsListSchema = z
  .union([z.string(), z.array(z.number())])
  .transform((value) => normalizeOffsets(value))
  .refine(
    (offsets) => offsets.length > 0,
    "Enter at least one whole day between 1 and 3650 (e.g. 60, 30, 15, 7, 1)"
  );

export const categoryIconSchema = z
  .enum(CATEGORY_ICON_KEYS)
  .nullable()
  .optional()
  .transform((value) => value ?? null);

export const categorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Category name is required")
    .max(80, "Name is too long"),
  icon: categoryIconSchema,
  defaultOffsets: offsetsListSchema,
});

export type CategoryFormValues = z.input<typeof categorySchema>;
export type ParsedCategoryInput = z.output<typeof categorySchema>;
