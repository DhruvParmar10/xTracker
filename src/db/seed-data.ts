import { normalizeEmail } from "@/lib/auth/paths";

export type SeedCategory = {
  name: string;
  defaultOffsets: number[];
};

export const SEED_CATEGORIES: readonly SeedCategory[] = [
  { name: "Passport", defaultOffsets: [180, 90, 30, 7, 1] },
  { name: "Driving licence", defaultOffsets: [60, 30, 15, 7, 1] },
  { name: "Vehicle insurance", defaultOffsets: [30, 15, 7, 1] },
  { name: "PUC certificate", defaultOffsets: [15, 7, 1] },
  { name: "Health insurance", defaultOffsets: [30, 15, 7, 1] },
  { name: "Other", defaultOffsets: [60, 30, 15, 7, 1] },
] as const;

export function buildAdminMemberSeed(input: { email: string; name: string }) {
  return {
    email: normalizeEmail(input.email),
    name: input.name.trim(),
    role: "admin" as const,
    hasAlertsEnabled: true,
  };
}
