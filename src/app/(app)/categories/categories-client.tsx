"use client";

import { useState, useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { PencilIcon, PlusIcon, TagIcon, Trash2Icon, XIcon } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { CategoryIconPicker } from "@/components/categories/category-icon-picker";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  getCategoryVisual,
  isCategoryIconKey,
} from "@/lib/items/category-visuals";
import {
  categorySchema,
  normalizeOffsets,
  type CategoryFormValues,
} from "@/lib/validations/category";
import { cn } from "cn";
import {
  createCategoryAction,
  deleteCategoryAction,
  updateCategoryAction,
} from "./actions";

export type CategoryRow = {
  id: string;
  name: string;
  icon: string | null;
  defaultOffsets: number[];
  itemCount: number;
};

const PRESET_OFFSETS = [180, 90, 60, 30, 15, 7, 1];

export function CategoriesClient({
  categories,
}: {
  categories: CategoryRow[];
}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryRow | null>(
    null
  );
  const [offsetsList, setOffsetsList] = useState<number[]>([60, 30, 15, 7, 1]);
  const [newOffsetInput, setNewOffsetInput] = useState("");
  const [offsetInputError, setOffsetInputError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: {
      name: "",
      icon: null,
      defaultOffsets: [60, 30, 15, 7, 1],
    },
  });

  const [watchedName, watchedIcon] = useWatch({
    control: form.control,
    name: ["name", "icon"],
  });

  function syncOffsets(next: number[]) {
    const sorted = Array.from(new Set(next)).sort((a, b) => b - a);
    setOffsetsList(sorted);
    form.setValue("defaultOffsets", sorted, { shouldValidate: true });
  }

  function openCreateDialog() {
    setEditingCategory(null);
    setFormError(null);
    setOffsetInputError(null);
    setNewOffsetInput("");
    const defaults = [60, 30, 15, 7, 1];
    setOffsetsList(defaults);
    form.reset({ name: "", icon: null, defaultOffsets: defaults });
    setDialogOpen(true);
  }

  function openEditDialog(category: CategoryRow) {
    setEditingCategory(category);
    setFormError(null);
    setOffsetInputError(null);
    setNewOffsetInput("");
    const sorted = [...category.defaultOffsets].sort((a, b) => b - a);
    setOffsetsList(sorted);
    form.reset({
      name: category.name,
      icon: isCategoryIconKey(category.icon) ? category.icon : null,
      defaultOffsets: sorted,
    });
    setDialogOpen(true);
  }

  function handleAddOffset() {
    setOffsetInputError(null);
    const parsed = normalizeOffsets(newOffsetInput);
    if (parsed.length === 0) {
      setOffsetInputError("Enter whole days between 1 and 3650.");
      return;
    }
    syncOffsets([...offsetsList, ...parsed]);
    setNewOffsetInput("");
  }

  function handleTogglePreset(day: number) {
    setOffsetInputError(null);
    if (offsetsList.includes(day)) {
      syncOffsets(offsetsList.filter((d) => d !== day));
    } else {
      syncOffsets([...offsetsList, day]);
    }
  }

  function onSubmit(values: CategoryFormValues) {
    setFormError(null);
    startTransition(async () => {
      const result = editingCategory
        ? await updateCategoryAction(editingCategory.id, values)
        : await createCategoryAction(values);

      if (!result.ok) {
        setFormError(result.error);
        return;
      }

      setBanner({ kind: "success", text: result.message });
      setDialogOpen(false);
    });
  }

  function handleDelete(category: CategoryRow) {
    setBanner(null);
    startTransition(async () => {
      const result = await deleteCategoryAction(category.id);
      if (!result.ok) {
        setBanner({ kind: "error", text: result.error });
        return;
      }
      setBanner({ kind: "success", text: result.message });
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          Configure document categories and default reminder offsets (days
          before expiry).
        </p>
        <Button
          onClick={openCreateDialog}
          className="rounded-full px-4 shadow-sm"
        >
          <PlusIcon />
          Add category
        </Button>
      </div>

      {banner ? (
        <Alert variant={banner.kind === "error" ? "destructive" : "default"}>
          <AlertDescription>{banner.text}</AlertDescription>
        </Alert>
      ) : null}

      <Card className="overflow-hidden rounded-2xl border-slate-200/80 bg-white shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="font-heading text-lg font-semibold text-slate-950">
            Categories ({categories.length})
          </CardTitle>
          <CardDescription>
            Expiry day (0d) is always included automatically alongside these
            offsets.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {categories.length === 0 ? (
            <p className="border-t border-slate-100 px-6 py-10 text-center text-sm text-slate-500">
              No categories yet. Add one or run{" "}
              <code className="font-mono">pnpm db:seed</code>.
            </p>
          ) : (
            <div className="overflow-x-auto border-t border-slate-100">
              <Table>
                <TableHeader className="bg-slate-50/70">
                  <TableRow>
                    <TableHead className="pl-6">Name</TableHead>
                    <TableHead>Default reminder offsets</TableHead>
                    <TableHead>Items</TableHead>
                    <TableHead className="pr-6 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {categories.map((category) => {
                    const visual = getCategoryVisual(
                      category.name,
                      category.icon
                    );
                    const Icon = visual.icon;

                    return (
                      <TableRow
                        key={category.id}
                        className="hover:bg-slate-50/70"
                      >
                        <TableCell className="pl-6 font-medium text-slate-950">
                          <div className="flex items-center gap-3">
                            <div
                              className={cn(
                                "flex size-9 shrink-0 items-center justify-center rounded-xl",
                                visual.tileClass
                              )}
                            >
                              <Icon className="size-4" />
                            </div>
                            <span>{category.name}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1.5">
                            {[...category.defaultOffsets]
                              .sort((a, b) => b - a)
                              .map((day) => (
                                <Badge
                                  key={day}
                                  variant="outline"
                                  className="rounded-full border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs text-slate-700"
                                >
                                  {day}d
                                </Badge>
                              ))}
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="inline-flex min-w-7 items-center justify-center rounded-full bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700 tabular-nums">
                            {category.itemCount}
                          </span>
                        </TableCell>
                        <TableCell className="pr-6 text-right">
                          <div className="flex justify-end gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => openEditDialog(category)}
                              className="rounded-full text-slate-600 hover:text-slate-950"
                            >
                              <PencilIcon />
                              Edit
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={isPending}
                              onClick={() => handleDelete(category)}
                              className="rounded-full text-slate-600 hover:text-red-700"
                            >
                              <Trash2Icon className="text-destructive" />
                              Delete
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <TagIcon className="size-4" />
              {editingCategory ? "Edit category" : "New category"}
            </DialogTitle>
            <DialogDescription>
              Set the category name, icon, and reminder schedule in days before
              expiry.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            {formError ? (
              <Alert variant="destructive">
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="category-name">Category name</Label>
              <Input
                id="category-name"
                placeholder="Passport"
                {...form.register("name")}
              />
              {form.formState.errors.name ? (
                <p className="text-xs text-destructive">
                  {form.formState.errors.name.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label>Icon</Label>
              <CategoryIconPicker
                value={isCategoryIconKey(watchedIcon) ? watchedIcon : null}
                onChange={(nextIcon) =>
                  form.setValue("icon", nextIcon, {
                    shouldValidate: true,
                    shouldDirty: true,
                  })
                }
                categoryName={watchedName ?? ""}
              />
              {form.formState.errors.icon ? (
                <p className="text-xs text-destructive">
                  {form.formState.errors.icon.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label>Reminder offsets (days before expiry)</Label>

              <div className="flex flex-wrap gap-1.5 rounded-lg border p-2.5">
                {offsetsList.length === 0 ? (
                  <span className="text-xs text-muted-foreground">
                    No days selected. Add at least one offset below.
                  </span>
                ) : (
                  offsetsList.map((day) => (
                    <Badge key={day} variant="secondary" className="gap-1 pr-1">
                      <span>{day}d</span>
                      <button
                        type="button"
                        aria-label={`Remove ${day} days`}
                        onClick={() =>
                          syncOffsets(offsetsList.filter((d) => d !== day))
                        }
                        className="rounded-full p-0.5 hover:bg-muted-foreground/20"
                      >
                        <XIcon className="size-3" />
                      </button>
                    </Badge>
                  ))
                )}
              </div>

              <div className="flex gap-2">
                <Input
                  value={newOffsetInput}
                  onChange={(e) => setNewOffsetInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddOffset();
                    }
                  }}
                  placeholder="Add days, e.g. 45 or 30, 15"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleAddOffset}
                >
                  Add
                </Button>
              </div>
              {offsetInputError ? (
                <p className="text-xs text-destructive">{offsetInputError}</p>
              ) : null}

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-xs text-muted-foreground">
                  Quick toggle:
                </span>
                {PRESET_OFFSETS.map((day) => {
                  const active = offsetsList.includes(day);
                  return (
                    <Button
                      key={day}
                      type="button"
                      size="xs"
                      variant={active ? "default" : "outline"}
                      onClick={() => handleTogglePreset(day)}
                    >
                      {day}d
                    </Button>
                  );
                })}
              </div>

              {form.formState.errors.defaultOffsets ? (
                <p className="text-xs text-destructive">
                  {form.formState.errors.defaultOffsets.message}
                </p>
              ) : null}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending
                  ? "Saving…"
                  : editingCategory
                    ? "Save category"
                    : "Create category"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
