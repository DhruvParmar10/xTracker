"use client";

import { useEffect, useState, useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { itemFormSchema, type ItemFormValues } from "@/lib/validations/item";
import { createItemAction, updateItemAction } from "@/app/(app)/items/actions";

type ItemFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingItem: ItemListRecord | null;
  members: MemberOption[];
  categories: CategoryOption[];
  defaultOwnerMemberId: string;
  onSuccess: (message: string) => void;
};

function buildDefaults(
  editingItem: ItemListRecord | null,
  defaultOwnerMemberId: string
): ItemFormValues {
  if (editingItem) {
    return {
      title: editingItem.title,
      ownerMemberId: editingItem.ownerMemberId,
      categoryId: editingItem.categoryId ?? "",
      idLast4: editingItem.idLast4 ?? "",
      issueDate: editingItem.issueDate ?? "",
      expiryDate: editingItem.expiryDate,
      offsetsOverride: editingItem.offsetsOverride
        ? [...editingItem.offsetsOverride].sort((a, b) => b - a).join(", ")
        : "",
      notes: editingItem.notes ?? "",
      watcherMemberIds: editingItem.watcherMemberIds,
    };
  }

  return {
    title: "",
    ownerMemberId: defaultOwnerMemberId,
    categoryId: "",
    idLast4: "",
    issueDate: "",
    expiryDate: "",
    offsetsOverride: "",
    notes: "",
    watcherMemberIds: [],
  };
}

export function ItemFormDialog({
  open,
  onOpenChange,
  editingItem,
  members,
  categories,
  defaultOwnerMemberId,
  onSuccess,
}: ItemFormDialogProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const form = useForm<ItemFormValues>({
    resolver: zodResolver(itemFormSchema),
    defaultValues: buildDefaults(editingItem, defaultOwnerMemberId),
  });

  useEffect(() => {
    if (open) {
      form.reset(buildDefaults(editingItem, defaultOwnerMemberId));
    }
  }, [open, editingItem, defaultOwnerMemberId, form]);

  const ownerNameById = new Map(members.map((m) => [m.id, m.name]));
  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));

  function onSubmit(values: ItemFormValues) {
    setFormError(null);
    startTransition(async () => {
      const result = editingItem
        ? await updateItemAction(editingItem.id, values)
        : await createItemAction(values);

      if (!result.ok) {
        setFormError(result.error);
        return;
      }

      onSuccess(result.message);
      onOpenChange(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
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
          {formError ? (
            <Alert variant="destructive">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="item-title">Title</Label>
            <Input
              id="item-title"
              placeholder="e.g. Car Comprehensive Insurance"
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
                      {categories.map((category) => (
                        <SelectItem key={category.id} value={category.id}>
                          {category.name}
                        </SelectItem>
                      ))}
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
              <Input
                id="item-issue-date"
                type="date"
                {...form.register("issueDate")}
              />
              {form.formState.errors.issueDate ? (
                <p className="text-xs text-destructive">
                  {form.formState.errors.issueDate.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="item-expiry-date">Expiry date</Label>
              <Input
                id="item-expiry-date"
                type="date"
                {...form.register("expiryDate")}
              />
              {form.formState.errors.expiryDate ? (
                <p className="text-xs text-destructive">
                  {form.formState.errors.expiryDate.message}
                </p>
              ) : null}
            </div>
          </div>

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
              onClick={() => onOpenChange(false)}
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
