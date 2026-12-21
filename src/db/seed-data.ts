import { normalizeEmail } from "@/lib/auth/paths";
import type { CategoryIconKey } from "@/lib/items/category-visuals";

export type SeedCategory = {
  name: string;
  icon: CategoryIconKey;
  defaultOffsets: number[];
};

export const SEED_CATEGORIES: readonly SeedCategory[] = [
  { name: "Passport", icon: "book-open", defaultOffsets: [180, 90, 30, 7, 1] },
  {
    name: "Driving licence",
    icon: "id-card",
    defaultOffsets: [60, 30, 15, 7, 1],
  },
  { name: "Vehicle insurance", icon: "car", defaultOffsets: [30, 15, 7, 1] },
  {
    name: "PUC certificate",
    icon: "shield-check",
    defaultOffsets: [15, 7, 1],
  },
  {
    name: "Health insurance",
    icon: "heart-pulse",
    defaultOffsets: [30, 15, 7, 1],
  },
  { name: "Other", icon: "tag", defaultOffsets: [60, 30, 15, 7, 1] },
] as const;

export function buildAdminMemberSeed(input: { email: string; name: string }) {
  return {
    email: normalizeEmail(input.email),
    name: input.name.trim(),
    role: "admin" as const,
    hasAlertsEnabled: true,
  };
}
