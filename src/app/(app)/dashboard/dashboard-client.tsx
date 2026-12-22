"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import {
  ArrowRightIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  XIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FyTrackerTable } from "@/components/dashboard/fy-tracker-table";
import { ExpiryBadge } from "@/components/items/expiry-badge";
import { RefreshButton } from "@/components/refresh-button";
import { ItemFormDialog } from "@/components/items/item-form-dialog";
import { RenewItemDialog } from "@/components/items/renew-item-dialog";
import { formatDisplayDate } from "@/lib/dates";
import { getCategoryVisual } from "@/lib/items/category-visuals";
import {
  buildFinancialYearMatrix,
  formatInr,
  getCurrentFinancialYearStart,
  getFrequencyShortLabel,
} from "@/lib/items/financial-year";
import { getCategoryBreakdown } from "@/lib/items/forecast";
import type {
  CategoryOption,
  ItemListRecord,
  MemberOption,
} from "@/lib/items/queries";
import { reorderMembersAction } from "@/app/(app)/members/actions";
import { cn } from "cn";

type DashboardClientProps = {
  items: ItemListRecord[];
  members: MemberOption[];
  categories: CategoryOption[];
  currentMemberId: string;
  currentMemberName: string;
  isAdmin: boolean;
  today: string;
};

const MAX_DASHBOARD_ITEMS = 10;

export function DashboardClient({
  items,
  members,
  categories,
  currentMemberId,
  currentMemberName,
  isAdmin,
  today,
}: DashboardClientProps) {
  const currentFyStartYear = useMemo(
    () => getCurrentFinancialYearStart(today),
    [today]
  );

  const [fyStartYear, setFyStartYear] = useState(currentFyStartYear);
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ItemListRecord | null>(null);
  const [renewTarget, setRenewTarget] = useState<ItemListRecord | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [optimisticOrderIds, setOptimisticOrderIds] = useState<string[] | null>(
    null
  );
  const [isReordering, startReorderTransition] = useTransition();

  const orderedMembers = useMemo(() => {
    if (!optimisticOrderIds) {
      return members;
    }
    const positionById = new Map(
      optimisticOrderIds.map((id, index) => [id, index + 1])
    );
    return [...members]
      .map((member) => ({
        ...member,
        sortOrder:
          positionById.get(member.id) ??
          member.sortOrder ??
          Number.MAX_SAFE_INTEGER,
      }))
      .sort((a, b) => {
        if (a.sortOrder !== b.sortOrder) {
          return a.sortOrder - b.sortOrder;
        }
        return a.name.localeCompare(b.name);
      });
  }, [members, optimisticOrderIds]);

  const matrix = useMemo(
    () =>
      buildFinancialYearMatrix({
        items,
        members: orderedMembers,
        fyStartYear,
        today,
      }),
    [items, orderedMembers, fyStartYear, today]
  );

  function handleReorderMembers(nextOrderIds: string[]) {
    setOptimisticOrderIds(nextOrderIds);
    startReorderTransition(async () => {
      const result = await reorderMembersAction(nextOrderIds);
      if (!result.ok) {
        setOptimisticOrderIds(null);
        toast.add({ title: result.error, type: "error" });
        return;
      }
      setOptimisticOrderIds(null);
      toast.add({ title: result.message, type: "success" });
    });
  }

  const categoryBreakdown = useMemo(
    () => getCategoryBreakdown(items, categories, today),
    [items, categories, today]
  );

  const categoryIconById = useMemo(
    () => new Map(categories.map((c) => [c.id, c.icon ?? null])),
    [categories]
  );

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) {
      return items;
    }
    return items.filter((item) =>
      [
        item.title,
        item.ownerName,
        item.categoryName ?? "",
        item.idLast4 ?? "",
        item.amount !== null ? String(item.amount) : "",
        ...item.watcherNames,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query)
    );
  }, [items, searchQuery]);

  const visibleItems = filteredItems.slice(0, MAX_DASHBOARD_ITEMS);
  const hiddenCount = Math.max(0, filteredItems.length - visibleItems.length);

  function openAddItem() {
    setEditingItem(null);
    setFormOpen(true);
  }

  function openEditItem(item: ItemListRecord) {
    setEditingItem(item);
    setFormOpen(true);
  }

  return (
    <div className="space-y-6">
      {/* Top Heading Bar matching wireframe: Dashboard · FY Based Tracker · Add item */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-950 uppercase">
            Dashboard
          </h1>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200/80 bg-blue-50/80 px-3 py-1 text-xs font-semibold text-blue-800">
            FY Based Tracker
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/90 px-3 py-1 text-xs text-slate-600 shadow-xs">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            <span>{currentMemberName}</span>
            <span className="text-slate-300">·</span>
            <span className="font-mono text-slate-500">
              {formatDisplayDate(today)}
            </span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <RefreshButton scope="dashboard" />
          <Button
            onClick={openAddItem}
            className="w-fit rounded-full px-4 shadow-sm"
          >
            <PlusIcon />
            Add item
          </Button>
        </div>
      </div>

      {/* Main 2-Column Area: FY Matrix (left) + Categories Overview (right) */}
      <div className="grid items-stretch gap-6 xl:grid-cols-[minmax(0,1fr)_305px]">
        <div className="min-w-0">
          <FyTrackerTable
            matrix={matrix}
            currentFyStartYear={currentFyStartYear}
            onPrevFy={() => setFyStartYear((y) => y - 1)}
            onNextFy={() => setFyStartYear((y) => y + 1)}
            onResetFy={() => setFyStartYear(currentFyStartYear)}
            onEditItem={openEditItem}
            onRenewItem={(item) => setRenewTarget(item)}
            onReorderMembers={handleReorderMembers}
            isReordering={isReordering}
          />
        </div>

        <Card className="rounded-2xl border-slate-200/80 bg-white py-5 shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between gap-2 px-5 pb-2">
            <div>
              <CardTitle className="font-heading text-lg font-semibold text-slate-950">
                Categories Overview
              </CardTitle>
              <CardDescription>Active volume by document type</CardDescription>
            </div>
            {isAdmin ? (
              <Link
                href="/categories"
                className="shrink-0 text-xs font-medium text-primary hover:underline"
              >
                Manage
              </Link>
            ) : null}
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 px-5">
            {categoryBreakdown.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                No categories configured yet.
              </p>
            ) : (
              categoryBreakdown.map((entry) => {
                const visual = getCategoryVisual(
                  entry.categoryName,
                  categoryIconById.get(entry.categoryId) ?? null
                );
                const Icon = visual.icon;
                return (
                  <div
                    key={entry.categoryId}
                    className="flex items-center justify-between gap-2 py-2.5 first:pt-1 last:pb-1"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div
                        className={cn(
                          "flex size-9 shrink-0 items-center justify-center rounded-xl",
                          visual.tileClass
                        )}
                      >
                        <Icon className="size-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-slate-500">
                          {entry.categoryName}
                        </p>
                        <p className="font-heading text-lg leading-tight font-bold text-slate-950 tabular-nums">
                          {entry.totalCount}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      {entry.urgentCount > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700">
                          +{entry.urgentCount} urgent
                        </span>
                      ) : entry.nextExpiryDate ? (
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                          Next {formatDisplayDate(entry.nextExpiryDate)}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">Clear</span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Full-Width Search + Max 10 Items List */}
      <div className="space-y-3">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search items, owners, categories, amounts, or last 4 digits..."
            aria-label="Search tracked items"
            className="h-12 w-full rounded-2xl border border-slate-200/90 bg-white pr-11 pl-11 text-sm text-slate-900 shadow-xs transition outline-none placeholder:text-slate-400 focus:border-primary focus:ring-2 focus:ring-primary/15"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="absolute top-1/2 right-3.5 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <XIcon className="size-4" />
            </button>
          ) : null}
        </div>

        {visibleItems.length === 0 ? (
          <div className="rounded-2xl border border-slate-200/80 bg-white px-6 py-10 text-center text-sm text-slate-500 shadow-xs">
            {searchQuery ? (
              <>
                No active items match &ldquo;{searchQuery}&rdquo;.{" "}
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="font-medium text-primary hover:underline"
                >
                  Reset search
                </button>
              </>
            ) : (
              <>
                No active items yet. Click{" "}
                <span className="font-medium text-slate-900">Add item</span> to
                start tracking expiries and premiums.
              </>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleItems.map((item) => {
              const visual = getCategoryVisual(
                item.categoryName,
                item.categoryIcon
              );
              const Icon = visual.icon;

              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-xs transition hover:border-slate-300/90 hover:bg-slate-50/60 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="flex min-w-0 items-start gap-3.5 sm:items-center">
                    <div
                      className={cn(
                        "flex size-10 shrink-0 items-center justify-center rounded-xl",
                        visual.tileClass
                      )}
                    >
                      <Icon className="size-4.5" />
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-semibold text-slate-950">
                          {item.title}
                        </span>
                        {item.idLast4 &&
                        !item.title
                          .toLowerCase()
                          .includes(item.idLast4.toLowerCase()) ? (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                            ••{item.idLast4}
                          </span>
                        ) : null}
                        {item.categoryName ? (
                          <Badge
                            variant="outline"
                            className={cn(
                              "rounded-full border px-2 py-0 text-[11px] font-medium",
                              visual.badgeClass
                            )}
                          >
                            {item.categoryName}
                          </Badge>
                        ) : null}
                        {item.amount !== null ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200/80 bg-emerald-50/80 px-2 py-0 text-[11px] font-semibold text-emerald-900 tabular-nums">
                            {formatInr(item.amount)}
                            <span className="font-normal text-emerald-700">
                              · {getFrequencyShortLabel(item.paymentFrequency)}
                            </span>
                          </span>
                        ) : item.paymentFrequency !== "one_time" ? (
                          <span className="rounded-full bg-slate-100 px-2 py-0 text-[11px] font-medium text-slate-600">
                            {getFrequencyShortLabel(item.paymentFrequency)}
                          </span>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span>{item.ownerName}</span>
                        {item.lastPremiumDueDate &&
                        item.lastPremiumDueDate !== item.expiryDate ? (
                          <>
                            <span className="font-mono text-slate-600 tabular-nums">
                              Last due{" "}
                              {formatDisplayDate(item.lastPremiumDueDate)}
                            </span>
                            <span className="font-mono text-slate-600 tabular-nums">
                              Maturity {formatDisplayDate(item.expiryDate)}
                            </span>
                          </>
                        ) : (
                          <span className="font-mono text-slate-600 tabular-nums">
                            {item.lastPremiumDueDate ? "Maturity" : "Due"}{" "}
                            {formatDisplayDate(item.expiryDate)}
                          </span>
                        )}
                        {item.watcherNames.length > 0 ? (
                          <span>Watchers: {item.watcherNames.join(", ")}</span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    <ExpiryBadge
                      expiryDate={
                        item.lastPremiumDueDate &&
                        item.lastPremiumDueDate < item.expiryDate
                          ? item.lastPremiumDueDate
                          : item.expiryDate
                      }
                      today={today}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setRenewTarget(item)}
                      className="rounded-full border-slate-200/90 bg-white hover:bg-slate-50"
                    >
                      <RefreshCwIcon />
                      Mark renewed
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => openEditItem(item)}
                      className="rounded-full text-slate-600 hover:text-slate-950"
                    >
                      <PencilIcon />
                      Edit
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 px-1 pt-1 text-xs text-slate-500">
          <span>
            Showing {visibleItems.length} of {filteredItems.length}{" "}
            {searchQuery ? "matching " : ""}item
            {filteredItems.length === 1 ? "" : "s"}
            {hiddenCount > 0 ? ` (max ${MAX_DASHBOARD_ITEMS} shown here)` : ""}
          </span>
          <Link
            href="/items"
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
          >
            View all items
            <ArrowRightIcon className="size-3.5" />
          </Link>
        </div>
      </div>

      <ItemFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editingItem={editingItem}
        members={members}
        categories={categories}
        defaultOwnerMemberId={currentMemberId}
        onSuccess={(message) => toast.add({ title: message, type: "success" })}
      />

      <RenewItemDialog
        item={renewTarget}
        onOpenChange={(open) => {
          if (!open) setRenewTarget(null);
        }}
        onSuccess={(message) => toast.add({ title: message, type: "success" })}
      />
    </div>
  );
}
