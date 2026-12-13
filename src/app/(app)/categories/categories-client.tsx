"use client";

import { useState, useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { PencilIcon, PlusIcon, TagIcon, Trash2Icon, XIcon } from "lucide-react";
import { useForm } from "react-hook-form";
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
  categorySchema,
  normalizeOffsets,
  type CategoryFormValues,
} from "@/lib/validations/category";
import {
  createCategoryAction,
  deleteCategoryAction,
  updateCategoryAction,
} from "./actions";

export type CategoryRow = {
  id: string;
  name: string;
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
      defaultOffsets: [60, 30, 15, 7, 1],
    },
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
    form.reset({ name: "", defaultOffsets: defaults });
    setDialogOpen(true);
  }

  function openEditDialog(category: CategoryRow) {
    setEditingCategory(category);
    setFormError(null);
    setOffsetInputError(null);
    setNewOffsetInput("");
    const sorted = [...category.defaultOffsets].sort((a, b) => b - a);
    setOffsetsList(sorted);
    form.reset({ name: category.name, defaultOffsets: sorted });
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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Configure document categories and default reminder offsets (days
          before expiry).
        </p>
        <Button onClick={openCreateDialog}>
          <PlusIcon />
          Add category
        </Button>
      </div>

      {banner ? (
        <Alert variant={banner.kind === "error" ? "destructive" : "default"}>
          <AlertDescription>{banner.text}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Categories ({categories.length})</CardTitle>
          <CardDescription>
            Expiry day (0d) is always included automatically alongside these
            offsets.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {categories.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No categories yet. Add one or run{" "}
              <code className="font-mono">pnpm db:seed</code>.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Default reminder offsets</TableHead>
                  <TableHead>Items</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {categories.map((category) => (
                  <TableRow key={category.id}>
                    <TableCell className="font-medium">
                      {category.name}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {[...category.defaultOffsets]
                          .sort((a, b) => b - a)
                          .map((day) => (
                            <Badge key={day} variant="secondary">
                              {day}d
                            </Badge>
                          ))}
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {category.itemCount}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => openEditDialog(category)}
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
                        >
                          <Trash2Icon className="text-destructive" />
                          Delete
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <TagIcon className="size-4" />
              {editingCategory ? "Edit category" : "New category"}
            </DialogTitle>
            <DialogDescription>
              Set the category name and reminder schedule in days before expiry.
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
