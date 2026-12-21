"use client";

import { useMemo, useState, useTransition } from "react";
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  CameraIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ExpiryBadge } from "@/components/items/expiry-badge";
import { ItemFormDialog } from "@/components/items/item-form-dialog";
import { RenewItemDialog } from "@/components/items/renew-item-dialog";
import { ScanDocumentDialog } from "@/components/items/scan-document-dialog";
import { formatDisplayDate } from "@/lib/dates";
import { getCategoryVisual } from "@/lib/items/category-visuals";
import type { OcrExtractedFields } from "@/lib/ocr";
import type {
  CategoryOption,
  ItemListRecord,
  MemberOption,
} from "@/lib/items/queries";
import { cn } from "cn";
import { deleteItemAction, setItemStatusAction } from "./actions";

type ItemsClientProps = {
  items: ItemListRecord[];
  members: MemberOption[];
  categories: CategoryOption[];
  currentMemberId: string;
  today: string;
};

export function ItemsClient({
  items,
  members,
  categories,
  currentMemberId,
  today,
}: ItemsClientProps) {
  const [statusFilter, setStatusFilter] = useState<
    "active" | "archived" | "all"
  >("active");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [ownerFilter, setOwnerFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ItemListRecord | null>(null);
  const [ocrDraft, setOcrDraft] = useState<OcrExtractedFields | null>(null);
  const [renewTarget, setRenewTarget] = useState<ItemListRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ItemListRecord | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));
  const memberNameById = new Map(members.map((m) => [m.id, m.name]));

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) {
        return false;
      }
      if (categoryFilter === "uncategorized" && item.categoryId !== null) {
        return false;
      }
      if (
        categoryFilter !== "all" &&
        categoryFilter !== "uncategorized" &&
        item.categoryId !== categoryFilter
      ) {
        return false;
      }
      if (ownerFilter !== "all" && item.ownerMemberId !== ownerFilter) {
        return false;
      }
      const query = searchQuery.trim().toLowerCase();
      if (query) {
        const haystack = [
          item.title,
          item.ownerName,
          item.categoryName ?? "",
          item.idLast4 ?? "",
          ...item.watcherNames,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }
      return true;
    });
  }, [items, statusFilter, categoryFilter, ownerFilter, searchQuery]);

  function openCreate() {
    setEditingItem(null);
    setOcrDraft(null);
    setFormOpen(true);
  }

  function openEdit(item: ItemListRecord) {
    setEditingItem(item);
    setOcrDraft(null);
    setFormOpen(true);
  }

  function handleOcrExtracted(extracted: OcrExtractedFields) {
    setEditingItem(null);
    setOcrDraft(extracted);
    setFormOpen(true);
  }

  function handleStatusChange(
    item: ItemListRecord,
    nextStatus: "active" | "archived"
  ) {
    setBanner(null);
    startTransition(async () => {
      const result = await setItemStatusAction(item.id, nextStatus);
      if (!result.ok) {
        setBanner({ kind: "error", text: result.error });
        return;
      }
      setBanner({ kind: "success", text: result.message });
    });
  }

  function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleteError(null);
    setBanner(null);
    startTransition(async () => {
      const result = await deleteItemAction(deleteTarget.id);
      if (!result.ok) {
        setDeleteError(result.error);
        return;
      }
      setDeleteTarget(null);
      setBanner({ kind: "success", text: result.message });
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          Filter, edit, archive, and renew tracked household items.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setScanOpen(true)}
            className="rounded-full border-slate-200/90 bg-white px-4 shadow-xs hover:bg-slate-50"
          >
            <CameraIcon />
            Scan
          </Button>
          <Button onClick={openCreate} className="rounded-full px-4 shadow-sm">
            <PlusIcon />
            Add item
          </Button>
        </div>
      </div>

      {banner ? (
        <Alert variant={banner.kind === "error" ? "destructive" : "default"}>
          <AlertDescription>{banner.text}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search items or owners..."
            aria-label="Search items"
            className="h-9 w-full rounded-xl border border-slate-200/90 bg-slate-50/70 pr-8 pl-9 text-sm text-slate-900 transition outline-none placeholder:text-slate-400 focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/15"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear item search"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
            >
              <XIcon className="size-3.5" />
            </button>
          ) : null}
        </div>
        <Select
          value={statusFilter}
          onValueChange={(val) => {
            if (val === "active" || val === "archived" || val === "all") {
              setStatusFilter(val);
            }
          }}
        >
          <SelectTrigger className="w-full rounded-xl bg-slate-50/70">
            <SelectValue>
              {(val) =>
                val === "archived"
                  ? "Status: Archived"
                  : val === "all"
                    ? "Status: All"
                    : "Status: Active"
              }
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="archived">Archived</SelectItem>
            <SelectItem value="all">All statuses</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={categoryFilter}
          onValueChange={(val) => {
            if (val) setCategoryFilter(val);
          }}
        >
          <SelectTrigger className="w-full rounded-xl bg-slate-50/70">
            <SelectValue>
              {(val) =>
                val === "all"
                  ? "Category: All"
                  : val === "uncategorized"
                    ? "Category: Uncategorized"
                    : `Category: ${categoryNameById.get(String(val)) ?? "All"}`
              }
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            <SelectItem value="uncategorized">Uncategorized</SelectItem>
            {categories.map((category) => {
              const Icon = getCategoryVisual(category.name, category.icon).icon;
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

        <Select
          value={ownerFilter}
          onValueChange={(val) => {
            if (val) setOwnerFilter(val);
          }}
        >
          <SelectTrigger className="w-full rounded-xl bg-slate-50/70">
            <SelectValue>
              {(val) =>
                val === "all"
                  ? "Owner: Everyone"
                  : `Owner: ${memberNameById.get(String(val)) ?? "Everyone"}`
              }
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All owners</SelectItem>
            {members.map((member) => (
              <SelectItem key={member.id} value={member.id}>
                {member.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Card className="overflow-hidden rounded-2xl border-slate-200/80 bg-white shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="font-heading text-lg font-semibold text-slate-950">
            Items ({filteredItems.length})
          </CardTitle>
          <CardDescription>
            Sorted by upcoming expiry date. Watchers also receive reminders.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {filteredItems.length === 0 ? (
            <p className="border-t border-slate-100 px-6 py-10 text-center text-sm text-slate-500">
              No items match the current filters.
            </p>
          ) : (
            <div className="overflow-x-auto border-t border-slate-100">
              <Table>
                <TableHeader className="bg-slate-50/70">
                  <TableRow>
                    <TableHead className="pl-6">Item</TableHead>
                    <TableHead>Owner</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Expiry</TableHead>
                    <TableHead>Watchers</TableHead>
                    <TableHead className="pr-6 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredItems.map((item) => {
                    const visual = getCategoryVisual(
                      item.categoryName,
                      item.categoryIcon
                    );
                    const Icon = visual.icon;

                    return (
                      <TableRow key={item.id} className="hover:bg-slate-50/70">
                        <TableCell className="pl-6">
                          <div className="flex items-center gap-3">
                            <div
                              className={cn(
                                "flex size-9 shrink-0 items-center justify-center rounded-xl",
                                visual.tileClass
                              )}
                            >
                              <Icon className="size-4" />
                            </div>
                            <div className="space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2 font-medium text-slate-950">
                                <span>{item.title}</span>
                                {item.idLast4 &&
                                !item.title
                                  .toLowerCase()
                                  .includes(item.idLast4.toLowerCase()) ? (
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                                    ••{item.idLast4}
                                  </span>
                                ) : null}
                                {item.status === "archived" ? (
                                  <Badge variant="secondary">Archived</Badge>
                                ) : null}
                              </div>
                              {item.latestRenewal ? (
                                <p className="text-xs text-slate-500">
                                  Renewed {item.renewalCount}× (last:{" "}
                                  <span className="font-mono">
                                    {formatDisplayDate(
                                      item.latestRenewal.oldExpiry
                                    )}{" "}
                                    →{" "}
                                    {formatDisplayDate(
                                      item.latestRenewal.newExpiry
                                    )}
                                  </span>
                                  )
                                </p>
                              ) : null}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-slate-700">
                          {item.ownerName}
                        </TableCell>
                        <TableCell>
                          {item.categoryName ? (
                            <Badge
                              variant="outline"
                              className={cn(
                                "rounded-full border px-2.5 py-0.5 text-xs font-medium",
                                visual.badgeClass
                              )}
                            >
                              {item.categoryName}
                            </Badge>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs text-slate-700 tabular-nums">
                              {formatDisplayDate(item.expiryDate)}
                            </span>
                            {item.status === "active" ? (
                              <ExpiryBadge
                                expiryDate={item.expiryDate}
                                today={today}
                              />
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell className="text-slate-600">
                          {item.watcherNames.length > 0
                            ? item.watcherNames.join(", ")
                            : "—"}
                        </TableCell>
                        <TableCell className="pr-6 text-right">
                          <div className="flex justify-end gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setRenewTarget(item)}
                              className="rounded-full border-slate-200/90 bg-white hover:bg-slate-50"
                            >
                              <RefreshCwIcon />
                              Renew
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => openEdit(item)}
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
                              onClick={() =>
                                handleStatusChange(
                                  item,
                                  item.status === "active"
                                    ? "archived"
                                    : "active"
                                )
                              }
                              className="rounded-full text-slate-600 hover:text-slate-950"
                            >
                              {item.status === "active" ? (
                                <>
                                  <ArchiveIcon />
                                  Archive
                                </>
                              ) : (
                                <>
                                  <ArchiveRestoreIcon />
                                  Restore
                                </>
                              )}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={isPending}
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteTarget(item);
                              }}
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

      <ScanDocumentDialog
        open={scanOpen}
        onOpenChange={setScanOpen}
        members={members}
        categories={categories}
        defaultOwnerMemberId={currentMemberId}
        onExtracted={handleOcrExtracted}
      />

      <ItemFormDialog
        open={formOpen}
        onOpenChange={(nextOpen) => {
          setFormOpen(nextOpen);
          if (!nextOpen) {
            setOcrDraft(null);
          }
        }}
        editingItem={editingItem}
        ocrDraft={ocrDraft}
        members={members}
        categories={categories}
        defaultOwnerMemberId={currentMemberId}
        onSuccess={(message) => setBanner({ kind: "success", text: message })}
      />

      <RenewItemDialog
        item={renewTarget}
        onOpenChange={(open) => {
          if (!open) setRenewTarget(null);
        }}
        onSuccess={(message) => setBanner({ kind: "success", text: message })}
      />

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !isPending) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete item</DialogTitle>
            <DialogDescription>
              Permanently delete{" "}
              <span className="font-medium text-slate-900">
                {deleteTarget?.title}
              </span>
              ? This also removes its renewal history and notification logs.
              Consider archiving if you only want to hide it.
            </DialogDescription>
          </DialogHeader>

          {deleteError ? (
            <Alert variant="destructive">
              <AlertDescription>{deleteError}</AlertDescription>
            </Alert>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => {
                setDeleteTarget(null);
                setDeleteError(null);
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isPending}
              onClick={handleConfirmDelete}
            >
              {isPending ? "Deleting…" : "Delete item"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
