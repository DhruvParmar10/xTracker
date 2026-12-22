"use client";

import { useTransition } from "react";
import { RefreshCwIcon } from "lucide-react";
import { cn } from "cn";
import { refreshTabDataAction, type RefreshScope } from "@/app/(app)/actions";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

const SCOPE_LABELS: Record<RefreshScope, string> = {
  dashboard: "Refresh dashboard",
  items: "Refresh items",
  members: "Refresh members",
  categories: "Refresh categories",
};

export function RefreshButton({
  scope,
  className,
}: {
  scope: RefreshScope;
  className?: string;
}) {
  const [isPending, startTransition] = useTransition();

  function handleRefresh() {
    startTransition(async () => {
      try {
        const result = await refreshTabDataAction(scope);
        if (!result.ok) {
          toast.add({ title: result.error, type: "error" });
          return;
        }
        toast.add({ title: result.message, type: "success" });
      } catch {
        toast.add({
          title:
            typeof navigator !== "undefined" && !navigator.onLine
              ? "You're offline. Connect to refresh data."
              : "Could not refresh data. Please try again.",
          type: "error",
        });
      }
    });
  }

  return (
    <Button
      type="button"
      variant="outline"
      disabled={isPending}
      onClick={handleRefresh}
      aria-label={SCOPE_LABELS[scope]}
      title={SCOPE_LABELS[scope]}
      className={cn(
        "rounded-full border-slate-200/90 bg-white px-3.5 text-slate-700 shadow-xs hover:bg-slate-50 hover:text-slate-950",
        className
      )}
    >
      <RefreshCwIcon className={cn(isPending && "animate-spin")} />
      <span>Refresh</span>
    </Button>
  );
}
