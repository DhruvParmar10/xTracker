import { Badge } from "@/components/ui/badge";
import { getExpiryStatus, type ExpiryBand } from "@/lib/items/expiry";
import { cn } from "cn";

const BAND_CLASSES: Record<ExpiryBand, string> = {
  red: "border-red-200 bg-red-100 text-red-900 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-200",
  amber:
    "border-amber-200 bg-amber-100 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-200",
  green:
    "border-emerald-200 bg-emerald-100 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-200",
};

export function ExpiryBadge({
  expiryDate,
  today,
}: {
  expiryDate: string;
  today: string;
}) {
  const status = getExpiryStatus(expiryDate, today);

  return (
    <Badge
      variant="outline"
      className={cn("font-medium", BAND_CLASSES[status.band])}
    >
      {status.label}
    </Badge>
  );
}
