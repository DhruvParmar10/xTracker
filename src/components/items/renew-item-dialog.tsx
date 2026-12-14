"use client";

import { useEffect, useState, useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { RefreshCwIcon } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { formatDisplayDate } from "@/lib/dates";
import {
  isRenewalAfterOldExpiry,
  renewItemSchema,
  type RenewItemValues,
} from "@/lib/validations/item";
import { renewItemAction } from "@/app/(app)/items/actions";

type RenewItemDialogProps = {
  item: { id: string; title: string; expiryDate: string } | null;
  onOpenChange: (open: boolean) => void;
  onSuccess: (message: string) => void;
};

export function RenewItemDialog({
  item,
  onOpenChange,
  onSuccess,
}: RenewItemDialogProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const form = useForm<RenewItemValues>({
    resolver: zodResolver(renewItemSchema),
    defaultValues: {
      itemId: item?.id ?? "",
      newExpiry: "",
    },
  });

  useEffect(() => {
    if (item) {
      form.reset({
        itemId: item.id,
        newExpiry: "",
      });
    }
  }, [item, form]);

  function onSubmit(values: RenewItemValues) {
    if (!item) return;
    setFormError(null);

    if (!isRenewalAfterOldExpiry(item.expiryDate, values.newExpiry)) {
      setFormError(
        `New expiry date must be after ${formatDisplayDate(item.expiryDate)}.`
      );
      return;
    }

    startTransition(async () => {
      const result = await renewItemAction(values);
      if (!result.ok) {
        setFormError(result.error);
        return;
      }
      onSuccess(result.message);
      onOpenChange(false);
    });
  }

  return (
    <Dialog open={Boolean(item)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <RefreshCwIcon className="size-4" />
            Mark renewed
          </DialogTitle>
          <DialogDescription>
            {item
              ? `Update expiry for "${item.title}" (currently ${formatDisplayDate(item.expiryDate)}) and record a renewal entry.`
              : ""}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          {formError ? (
            <Alert variant="destructive">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="renew-new-expiry">New expiry date</Label>
            <Controller
              control={form.control}
              name="newExpiry"
              render={({ field }) => (
                <DateInput
                  id="renew-new-expiry"
                  min={item?.expiryDate}
                  value={typeof field.value === "string" ? field.value : ""}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                />
              )}
            />
            {form.formState.errors.newExpiry ? (
              <p className="text-xs text-destructive">
                {form.formState.errors.newExpiry.message}
              </p>
            ) : null}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Saving…" : "Confirm renewal"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
