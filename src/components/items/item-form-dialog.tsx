"use client";

import { useEffect, useState, useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ChevronDownIcon,
  ChevronUpIcon,
  ScanTextIcon,
  SparklesIcon,
} from "lucide-react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DateInput } from "@/components/ui/date-input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type {
  CategoryOption,
  ItemListRecord,
  MemberOption,
} from "@/lib/items/queries";
import { formatDisplayDate } from "@/lib/dates";
import { getCategoryVisual } from "@/lib/items/category-visuals";
import { isLicCategoryName } from "@/lib/items/financial-year";
import { buildItemTitle } from "@/lib/items/title";
import {
  itemFormSchema,
  PAYMENT_FREQUENCIES,
  PAYMENT_FREQUENCY_LABELS,
  type ItemFormValues,
} from "@/lib/validations/item";
import type { OcrExtractedFields } from "@/lib/ocr";
import { cn } from "cn";
import { createItemAction, updateItemAction } from "@/app/(app)/items/actions";

type ItemFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingItem: ItemListRecord | null;
  ocrDraft?: OcrExtractedFields | null;
  members: MemberOption[];
  categories: CategoryOption[];
  defaultOwnerMemberId: string;
  onSuccess: (message: string) => void;
};

function buildDefaults(
  editingItem: ItemListRecord | null,
  defaultOwnerMemberId: string,
  ocrDraft?: OcrExtractedFields | null
): ItemFormValues {
  if (editingItem) {
    return {
      title: editingItem.title,
      ownerMemberId: editingItem.ownerMemberId,
      categoryId: editingItem.categoryId ?? "",
      idLast4: editingItem.idLast4 ?? "",
      issueDate: editingItem.issueDate ?? "",
      lastPremiumDueDate: editingItem.lastPremiumDueDate ?? "",
      expiryDate: editingItem.expiryDate,
      amount: editingItem.amount !== null ? String(editingItem.amount) : "",
      paymentFrequency: editingItem.paymentFrequency,
      offsetsOverride: editingItem.offsetsOverride
        ? [...editingItem.offsetsOverride].sort((a, b) => b - a).join(", ")
        : "",
      notes: editingItem.notes ?? "",
      watcherMemberIds: editingItem.watcherMemberIds,
    };
  }

  if (ocrDraft) {
    return {
      title: ocrDraft.title,
      ownerMemberId: ocrDraft.matchedMemberId ?? defaultOwnerMemberId,
      categoryId: ocrDraft.categoryId ?? "",
      idLast4: ocrDraft.idLast4 ?? "",
      issueDate: ocrDraft.issueDate ?? "",
      lastPremiumDueDate: "",
      expiryDate: ocrDraft.expiryDate ?? "",
      amount: "",
      paymentFrequency: "one_time",
      offsetsOverride: "",
      notes: "",
      watcherMemberIds: [],
    };
  }

  return {
    title: "",
    ownerMemberId: defaultOwnerMemberId,
    categoryId: "",
    idLast4: "",
    issueDate: "",
    lastPremiumDueDate: "",
    expiryDate: "",
    amount: "",
    paymentFrequency: "one_time",
    offsetsOverride: "",
    notes: "",
    watcherMemberIds: [],
  };
}

export function ItemFormDialog({
  open,
  onOpenChange,
  editingItem,
  ocrDraft = null,
  members,
  categories,
  defaultOwnerMemberId,
  onSuccess,
}: ItemFormDialogProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const [showRawOcr, setShowRawOcr] = useState(false);
  const [isPending, startTransition] = useTransition();

  const form = useForm<ItemFormValues>({
    resolver: zodResolver(itemFormSchema),
    defaultValues: buildDefaults(editingItem, defaultOwnerMemberId, ocrDraft),
  });

  const [
    watchedExpiryDate,
    watchedOwnerId,
    watchedCategoryId,
    watchedIdLast4,
    watchedTitle,
  ] = useWatch({
    control: form.control,
    name: ["expiryDate", "ownerMemberId", "categoryId", "idLast4", "title"],
  });

  useEffect(() => {
    if (open) {
      form.reset(buildDefaults(editingItem, defaultOwnerMemberId, ocrDraft));
    }
  }, [open, editingItem, ocrDraft, defaultOwnerMemberId, form]);

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setFormError(null);
      setShowRawOcr(false);
    }
    onOpenChange(nextOpen);
  }

  const ownerNameById = new Map(members.map((m) => [m.id, m.name]));
  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));

  const selectedCategoryName =
    typeof watchedCategoryId === "string" && watchedCategoryId
      ? (categoryNameById.get(watchedCategoryId) ?? null)
      : null;
  const showPaymentFields = isLicCategoryName(selectedCategoryName);

  const suggestedTitle = buildItemTitle({
    ownerName: watchedOwnerId
      ? (ownerNameById.get(watchedOwnerId) ?? null)
      : null,
    typeLabel: selectedCategoryName,
    idLast4: typeof watchedIdLast4 === "string" ? watchedIdLast4 : null,
  });

  function onSubmit(values: ItemFormValues) {
    setFormError(null);
    const payload: ItemFormValues = showPaymentFields
      ? values
      : {
          ...values,
          lastPremiumDueDate: "",
          amount: "",
          paymentFrequency: "one_time",
        };

    startTransition(async () => {
      const result = editingItem
        ? await updateItemAction(editingItem.id, payload)
        : await createItemAction(payload);

      if (!result.ok) {
        setFormError(result.error);
        return;
      }

      onSuccess(result.message);
      handleOpenChange(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {editingItem ? "Edit item" : "Add tracked item"}
          </DialogTitle>
          <DialogDescription>
            Store only the last 4 characters of any ID or policy number.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          {!editingItem && ocrDraft ? (
            <div className="space-y-2.5 rounded-xl border border-blue-200/80 bg-blue-50/70 p-3 text-xs text-slate-700">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-medium text-slate-900">
                  <ScanTextIcon className="size-3.5 text-primary" />
                  <span>Pre-filled from OCR — verify before saving</span>
                </div>
                {typeof ocrDraft.confidence === "number" &&
                ocrDraft.confidence > 0 ? (
                  <Badge
                    variant="outline"
                    className="rounded-full border-blue-200 bg-white px-2 py-0 text-[11px] font-medium text-slate-700"
                  >
                    {ocrDraft.confidence}% confidence
                  </Badge>
                ) : null}
              </div>

              {ocrDraft.warnings.length > 0 ? (
                <ul className="list-disc space-y-0.5 pl-4 text-amber-800">
                  {ocrDraft.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              ) : null}

              {ocrDraft.alternateExpiryDates.length > 0 ? (
                <div className="space-y-1.5">
                  <p className="font-medium text-slate-700">
                    Detected dates (tap to use as expiry):
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {ocrDraft.expiryDate ? (
                      <button
                        type="button"
                        onClick={() =>
                          form.setValue("expiryDate", ocrDraft.expiryDate!, {
                            shouldDirty: true,
                            shouldValidate: true,
                          })
                        }
                        className={cn(
                          "rounded-full border px-2.5 py-0.5 font-mono text-[11px] transition",
                          watchedExpiryDate === ocrDraft.expiryDate
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                        )}
                      >
                        Primary: {formatDisplayDate(ocrDraft.expiryDate)}
                      </button>
                    ) : null}
                    {ocrDraft.alternateExpiryDates.map((alt) => (
                      <button
                        key={`${alt.label}-${alt.date}`}
                        type="button"
                        onClick={() =>
                          form.setValue("expiryDate", alt.date, {
                            shouldDirty: true,
                            shouldValidate: true,
                          })
                        }
                        className={cn(
                          "rounded-full border px-2.5 py-0.5 font-mono text-[11px] transition",
                          watchedExpiryDate === alt.date
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                        )}
                      >
                        {alt.label}: {formatDisplayDate(alt.date)}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {ocrDraft.rawText ? (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowRawOcr((prev) => !prev)}
                    className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900"
                  >
                    {showRawOcr ? (
                      <>
                        <ChevronUpIcon className="size-3.5" />
                        Hide raw OCR text
                      </>
                    ) : (
                      <>
                        <ChevronDownIcon className="size-3.5" />
                        Show raw OCR text
                      </>
                    )}
                  </button>
                  {showRawOcr ? (
                    <pre className="mt-1.5 max-h-32 overflow-auto rounded-lg border border-slate-200 bg-white p-2 font-mono text-[11px] whitespace-pre-wrap text-slate-600">
                      {ocrDraft.rawText}
                    </pre>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {formError ? (
            <Alert variant="destructive">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          ) : null}

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="item-title">Title</Label>
              {suggestedTitle && suggestedTitle !== watchedTitle ? (
                <button
                  type="button"
                  onClick={() =>
                    form.setValue("title", suggestedTitle, {
                      shouldDirty: true,
                      shouldValidate: true,
                    })
                  }
                  className="inline-flex max-w-full items-center gap-1 truncate rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 transition hover:border-primary/40 hover:bg-blue-50/70 hover:text-primary"
                >
                  <SparklesIcon className="size-3 shrink-0 text-primary" />
                  <span className="truncate">Use: {suggestedTitle}</span>
                </button>
              ) : null}
            </div>
            <Input
              id="item-title"
              placeholder="e.g. Dhruv · Driving licence · ••5821"
              {...form.register("title")}
            />
            {form.formState.errors.title ? (
              <p className="text-xs text-destructive">
                {form.formState.errors.title.message}
              </p>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="item-owner">Owner</Label>
              <Controller
                control={form.control}
                name="ownerMemberId"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={(val) => {
                      if (val) field.onChange(val);
                    }}
                  >
                    <SelectTrigger id="item-owner" className="w-full">
                      <SelectValue>
                        {(val) =>
                          val
                            ? (ownerNameById.get(String(val)) ?? "Select owner")
                            : "Select owner"
                        }
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {members.map((member) => (
                        <SelectItem key={member.id} value={member.id}>
                          {member.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {form.formState.errors.ownerMemberId ? (
                <p className="text-xs text-destructive">
                  {form.formState.errors.ownerMemberId.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="item-category">Category</Label>
              <Controller
                control={form.control}
                name="categoryId"
                render={({ field }) => (
                  <Select
                    value={field.value ? String(field.value) : "__none__"}
                    onValueChange={(val) => {
                      field.onChange(val === "__none__" || !val ? "" : val);
                    }}
                  >
                    <SelectTrigger id="item-category" className="w-full">
                      <SelectValue>
                        {(val) =>
                          val && val !== "__none__"
                            ? (categoryNameById.get(String(val)) ??
                              "Uncategorized")
                            : "Uncategorized"
                        }
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">Uncategorized</SelectItem>
                      {categories.map((category) => {
                        const Icon = getCategoryVisual(
                          category.name,
                          category.icon
                        ).icon;
                        return (
                          <SelectItem key={category.id} value={category.id}>
                            <span className="flex items-center gap-2">
                              <Icon className="size-3.5 shrink-0 text-slate-500" />
                              <span>{category.name}</span>
                            </span>
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                )}
              />
              {form.formState.errors.categoryId ? (
                <p className="text-xs text-destructive">
                  {form.formState.errors.categoryId.message}
                </p>
              ) : null}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="item-issue-date">Issue date (optional)</Label>
              <Controller
                control={form.control}
                name="issueDate"
                render={({ field }) => (
                  <DateInput
                    id="item-issue-date"
                    value={typeof field.value === "string" ? field.value : ""}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
              {form.formState.errors.issueDate ? (
                <p className="text-xs text-destructive">
                  {form.formState.errors.issueDate.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="item-expiry-date">
                {showPaymentFields ? "Maturity date" : "Expiry / due date"}
              </Label>
              <Controller
                control={form.control}
                name="expiryDate"
                render={({ field }) => (
                  <DateInput
                    id="item-expiry-date"
                    value={typeof field.value === "string" ? field.value : ""}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
              {form.formState.errors.expiryDate ? (
                <p className="text-xs text-destructive">
                  {form.formState.errors.expiryDate.message}
                </p>
              ) : null}
            </div>
          </div>

          {showPaymentFields ? (
            <div className="space-y-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="item-last-premium-due">
                  Last premium due date (optional)
                </Label>
                <Controller
                  control={form.control}
                  name="lastPremiumDueDate"
                  render={({ field }) => (
                    <DateInput
                      id="item-last-premium-due"
                      value={typeof field.value === "string" ? field.value : ""}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                    />
                  )}
                />
                <p className="text-xs text-slate-500">
                  Final date a premium is payable. Reminders fire for both last
                  premium due and maturity date.
                </p>
                {form.formState.errors.lastPremiumDueDate ? (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.lastPremiumDueDate.message}
                  </p>
                ) : null}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="item-amount">
                    Premium / amount ₹ (optional)
                  </Label>
                  <Input
                    id="item-amount"
                    type="text"
                    inputMode="decimal"
                    placeholder="e.g. 12573"
                    {...form.register("amount")}
                  />
                  {form.formState.errors.amount ? (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.amount.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="item-frequency">Payment term</Label>
                  <Controller
                    control={form.control}
                    name="paymentFrequency"
                    render={({ field }) => (
                      <Select
                        value={field.value ?? "one_time"}
                        onValueChange={(val) => {
                          if (val) field.onChange(val);
                        }}
                      >
                        <SelectTrigger id="item-frequency" className="w-full">
                          <SelectValue>
                            {(val) =>
                              PAYMENT_FREQUENCY_LABELS[
                                (val ??
                                  "one_time") as keyof typeof PAYMENT_FREQUENCY_LABELS
                              ] ?? PAYMENT_FREQUENCY_LABELS.one_time
                            }
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {PAYMENT_FREQUENCIES.map((freq) => (
                            <SelectItem key={freq} value={freq}>
                              {PAYMENT_FREQUENCY_LABELS[freq]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                  {form.formState.errors.paymentFrequency ? (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.paymentFrequency.message}
                    </p>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="item-id-last4">
                Last 4 of ID / policy (optional)
              </Label>
              <Input
                id="item-id-last4"
                maxLength={4}
                placeholder="e.g. 4821"
                {...form.register("idLast4")}
              />
              {form.formState.errors.idLast4 ? (
                <p className="text-xs text-destructive">
                  {form.formState.errors.idLast4.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="item-offsets">
                Custom offsets (days, optional)
              </Label>
              <Input
                id="item-offsets"
                placeholder="e.g. 60, 30, 7, 1"
                {...form.register("offsetsOverride")}
              />
              {form.formState.errors.offsetsOverride ? (
                <p className="text-xs text-destructive">
                  {form.formState.errors.offsetsOverride.message}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Watchers (also receive reminders)</Label>
            <Controller
              control={form.control}
              name="watcherMemberIds"
              render={({ field }) => {
                const selected = new Set(field.value ?? []);
                return (
                  <div className="grid gap-2 rounded-lg border p-3 sm:grid-cols-2">
                    {members.map((member) => {
                      const isChecked = selected.has(member.id);
                      return (
                        <label
                          key={member.id}
                          className="flex items-center gap-2 text-sm"
                        >
                          <Checkbox
                            checked={isChecked}
                            onCheckedChange={(checked) => {
                              const next = new Set(selected);
                              if (checked) {
                                next.add(member.id);
                              } else {
                                next.delete(member.id);
                              }
                              field.onChange(Array.from(next));
                            }}
                          />
                          <span>{member.name}</span>
                        </label>
                      );
                    })}
                  </div>
                );
              }}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="item-notes">Notes (optional)</Label>
            <Textarea
              id="item-notes"
              rows={2}
              placeholder="Renewal agent, portal URL, or helpful context"
              {...form.register("notes")}
            />
            {form.formState.errors.notes ? (
              <p className="text-xs text-destructive">
                {form.formState.errors.notes.message}
              </p>
            ) : null}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending
                ? "Saving…"
                : editingItem
                  ? "Save changes"
                  : "Add item"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
