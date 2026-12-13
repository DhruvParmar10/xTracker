"use client";

import { useMemo, useState, useTransition } from "react";
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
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
import type {
  CategoryOption,
  ItemListRecord,
  MemberOption,
} from "@/lib/items/queries";
import { setItemStatusAction } from "./actions";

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

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ItemListRecord | null>(null);
  const [renewTarget, setRenewTarget] = useState<ItemListRecord | null>(null);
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
      return true;
    });
  }, [items, statusFilter, categoryFilter, ownerFilter]);

  function openCreate() {
    setEditingItem(null);
    setFormOpen(true);
  }

  function openEdit(item: ItemListRecord) {
    setEditingItem(item);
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Filter, edit, archive, and renew tracked household items.
        </p>
        <Button onClick={openCreate}>
          <PlusIcon />
          Add item
        </Button>
      </div>

      {banner ? (
        <Alert variant={banner.kind === "error" ? "destructive" : "default"}>
          <AlertDescription>{banner.text}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <Select
          value={statusFilter}
          onValueChange={(val) => {
            if (val === "active" || val === "archived" || val === "all") {
              setStatusFilter(val);
            }
          }}
        >
          <SelectTrigger className="w-full">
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
          <SelectTrigger className="w-full">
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
            {categories.map((category) => (
              <SelectItem key={category.id} value={category.id}>
                {category.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={ownerFilter}
          onValueChange={(val) => {
            if (val) setOwnerFilter(val);
          }}
        >
          <SelectTrigger className="w-full">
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

      <Card>
        <CardHeader>
          <CardTitle>Items ({filteredItems.length})</CardTitle>
          <CardDescription>
            Sorted by upcoming expiry date. Watchers also receive reminders.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {filteredItems.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No items match the current filters.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item</TableHead>
                  <TableHead>Owner</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Expiry</TableHead>
                  <TableHead>Watchers</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredItems.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2 font-medium">
                          <span>{item.title}</span>
                          {item.idLast4 ? (
                            <span className="font-mono text-xs text-muted-foreground">
                              ••{item.idLast4}
                            </span>
                          ) : null}
                          {item.status === "archived" ? (
                            <Badge variant="secondary">Archived</Badge>
                          ) : null}
                        </div>
                        {item.latestRenewal ? (
                          <p className="text-xs text-muted-foreground">
                            Renewed {item.renewalCount}× (last:{" "}
                            {item.latestRenewal.oldExpiry} →{" "}
                            {item.latestRenewal.newExpiry})
                          </p>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell>{item.ownerName}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {item.categoryName ?? "—"}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs">
                          {item.expiryDate}
                        </span>
                        {item.status === "active" ? (
                          <ExpiryBadge
                            expiryDate={item.expiryDate}
                            today={today}
                          />
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {item.watcherNames.length > 0
                        ? item.watcherNames.join(", ")
                        : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setRenewTarget(item)}
                        >
                          <RefreshCwIcon />
                          Renew
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => openEdit(item)}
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
                              item.status === "active" ? "archived" : "active"
                            )
                          }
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
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <ItemFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editingItem={editingItem}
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
    </div>
  );
}
