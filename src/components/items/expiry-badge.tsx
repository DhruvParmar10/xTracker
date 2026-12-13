import { getExpiryStatus, type ExpiryBand } from "@/lib/items/expiry";
import { cn } from "cn";

const BAND_CLASSES: Record<ExpiryBand, { pill: string; dot: string }> = {
  red: {
    pill: "border-red-200/90 bg-red-50/90 text-red-800",
    dot: "bg-red-500",
  },
  amber: {
    pill: "border-amber-200/90 bg-amber-50/90 text-amber-800",
    dot: "bg-amber-500",
  },
  green: {
    pill: "border-emerald-200/90 bg-emerald-50/90 text-emerald-800",
    dot: "bg-emerald-500",
  },
};

export function ExpiryBadge({
  expiryDate,
  today,
}: {
  expiryDate: string;
  today: string;
}) {
  const status = getExpiryStatus(expiryDate, today);
  const style = BAND_CLASSES[status.band];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        style.pill
      )}
    >
      <span
        className={cn("size-1.5 rounded-full", style.dot)}
        aria-hidden="true"
      />
      <span>{status.label}</span>
    </span>
  );
}
