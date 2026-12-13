"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import {
  ArrowRightIcon,
  CalendarClockIcon,
  MailIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  SparklesIcon,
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
import { ExpiryBadge } from "@/components/items/expiry-badge";
import { ItemFormDialog } from "@/components/items/item-form-dialog";
import { RenewItemDialog } from "@/components/items/renew-item-dialog";
import { getCategoryVisual } from "@/lib/items/category-visuals";
import { getExpiryStatus } from "@/lib/items/expiry";
import {
  getCategoryBreakdown,
  getSixMonthExpiryForecast,
} from "@/lib/items/forecast";
import type {
  CategoryOption,
  ItemListRecord,
  MemberOption,
  RenewalHistoryRecord,
} from "@/lib/items/queries";
import { cn } from "cn";
import { sendTestReminderAction } from "./actions";

type DashboardClientProps = {
  items: ItemListRecord[];
  members: MemberOption[];
  categories: CategoryOption[];
  recentRenewals: RenewalHistoryRecord[];
  currentMemberId: string;
  currentMemberName: string;
  isAdmin: boolean;
  today: string;
};

const BLOCK_ROWS = 5;

export function DashboardClient({
  items,
  members,
  categories,
  recentRenewals,
  currentMemberId,
  currentMemberName,
  isAdmin,
  today,
}: DashboardClientProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ItemListRecord | null>(null);
  const [renewTarget, setRenewTarget] = useState<ItemListRecord | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedMonthKey, setSelectedMonthKey] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const [isTestPending, startTestTransition] = useTransition();

  function handleSendTestReminder() {
    setBanner(null);
    startTestTransition(async () => {
      const result = await sendTestReminderAction();
      if (!result.ok) {
        setBanner({ kind: "error", text: result.error });
        return;
      }
      setBanner({ kind: "success", text: result.message });
    });
  }

  const activeItems = useMemo(
    () => items.filter((item) => item.status === "active"),
    [items]
  );

  const counts = useMemo(() => {
    let red = 0;
    let amber = 0;
    let green = 0;
    for (const item of activeItems) {
      const { band } = getExpiryStatus(item.expiryDate, today);
      if (band === "red") red += 1;
      else if (band === "amber") amber += 1;
      else green += 1;
    }
    const total = activeItems.length;
    const healthyPercent = total > 0 ? Math.round((green / total) * 100) : 100;
    return { red, amber, green, total, healthyPercent };
  }, [activeItems, today]);

  const forecastBuckets = useMemo(
    () => getSixMonthExpiryForecast(activeItems, today),
    [activeItems, today]
  );

  const maxBucketCount = useMemo(
    () => Math.max(1, ...forecastBuckets.map((bucket) => bucket.count)),
    [forecastBuckets]
  );

  const activeMonthKey = useMemo(() => {
    if (
      selectedMonthKey &&
      forecastBuckets.some((bucket) => bucket.monthKey === selectedMonthKey)
    ) {
      return selectedMonthKey;
    }
    let peak = forecastBuckets[0];
    for (const bucket of forecastBuckets) {
      if (peak && bucket.count > peak.count) {
        peak = bucket;
      }
    }
    return peak?.monthKey ?? null;
  }, [forecastBuckets, selectedMonthKey]);

  const categoryBreakdown = useMemo(
    () => getCategoryBreakdown(activeItems, categories, today),
    [activeItems, categories, today]
  );

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) {
      return activeItems;
    }
    return activeItems.filter((item) =>
      [
        item.title,
        item.ownerName,
        item.categoryName ?? "",
        item.idLast4 ?? "",
        ...item.watcherNames,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query)
    );
  }, [activeItems, searchQuery]);

  const windowLabel =
    forecastBuckets.length >= 2
      ? `${forecastBuckets[0].label} – ${forecastBuckets[forecastBuckets.length - 1].label} ${forecastBuckets[forecastBuckets.length - 1].year}`
      : today;

  const totalBarDenom = Math.max(counts.total, 1);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-72">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search items, owners, categories..."
              aria-label="Search active expiries"
              className="h-10 w-full rounded-full border border-slate-200/90 bg-white pr-9 pl-10 text-sm text-slate-900 shadow-xs transition outline-none placeholder:text-slate-400 focus:border-primary focus:ring-2 focus:ring-primary/15"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <XIcon className="size-3.5" />
              </button>
            ) : null}
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/90 px-3 py-1.5 text-xs text-slate-600 shadow-xs">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            <span>{currentMemberName}</span>
            <span className="text-slate-300">·</span>
            <span className="font-mono text-slate-500">{today}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin ? (
            <Button
              type="button"
              variant="outline"
              disabled={isTestPending}
              onClick={handleSendTestReminder}
              className="rounded-full border-slate-200/90 bg-white hover:bg-slate-50"
            >
              <MailIcon />
              {isTestPending ? "Sending test…" : "Send test reminder"}
            </Button>
          ) : null}
          <Button
            onClick={() => {
              setEditingItem(null);
              setFormOpen(true);
            }}
            className="rounded-full px-4 shadow-sm"
          >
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

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(320px,1fr)]">
        <div className="space-y-6">
          {/* Top-left Bento: Expiry Health Summary + 6-Month Segmented Cobalt Block Chart */}
          <Card className="rounded-2xl border-slate-200/80 bg-white shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between gap-3 pb-2">
              <div>
                <CardTitle className="font-heading text-lg font-semibold text-slate-950">
                  Expiry Health Summary
                </CardTitle>
                <CardDescription>
                  Upcoming renewal pressure across the next six months
                </CardDescription>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-600">
                <CalendarClockIcon className="size-3.5 text-primary" />
                {windowLabel}
              </span>
            </CardHeader>

            <CardContent className="grid gap-6 pt-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:items-end">
              <div className="space-y-5">
                <div>
                  <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                    Active Tracked Items
                  </p>
                  <div className="mt-1.5 flex items-baseline gap-2.5">
                    <span className="font-heading text-4xl font-bold tracking-tight text-slate-950 tabular-nums">
                      {counts.total}
                    </span>
                    <span className="inline-flex items-center rounded-md bg-[#d6f55d] px-2 py-0.5 text-xs font-semibold text-slate-950 tabular-nums">
                      {counts.healthyPercent}% healthy
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="grid grid-cols-[120px_minmax(0,1fr)_32px] items-center gap-3 text-xs">
                    <span className="font-medium text-slate-600">
                      Urgent (&lt;30d)
                    </span>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-red-500 transition-all"
                        style={{
                          width: `${(counts.red / totalBarDenom) * 100}%`,
                        }}
                      />
                    </div>
                    <span className="text-right font-mono font-semibold text-slate-800 tabular-nums">
                      {counts.red}
                    </span>
                  </div>

                  <div className="grid grid-cols-[120px_minmax(0,1fr)_32px] items-center gap-3 text-xs">
                    <span className="font-medium text-slate-600">
                      Upcoming (30–89d)
                    </span>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-amber-400 transition-all"
                        style={{
                          width: `${(counts.amber / totalBarDenom) * 100}%`,
                        }}
                      />
                    </div>
                    <span className="text-right font-mono font-semibold text-slate-800 tabular-nums">
                      {counts.amber}
                    </span>
                  </div>

                  <div className="grid grid-cols-[120px_minmax(0,1fr)_32px] items-center gap-3 text-xs">
                    <span className="font-medium text-slate-600">
                      Healthy (90+d)
                    </span>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-primary transition-all"
                        style={{
                          width: `${(counts.green / totalBarDenom) * 100}%`,
                        }}
                      />
                    </div>
                    <span className="text-right font-mono font-semibold text-slate-800 tabular-nums">
                      {counts.green}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
                  <span className="inline-flex size-6 items-center justify-center rounded-full border-2 border-primary/30 bg-primary/10 font-mono text-[10px] font-bold text-primary">
                    {counts.healthyPercent}%
                  </span>
                  <span>
                    <strong className="font-semibold text-slate-900">
                      {counts.green} of {counts.total}
                    </strong>{" "}
                    items have 90+ days runway
                  </span>
                </div>
              </div>

              {/* Segmented Cobalt Stacked Block Forecast */}
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                <div className="grid grid-cols-6 items-end gap-2 sm:gap-3">
                  {forecastBuckets.map((bucket) => {
                    const filledBlocks =
                      bucket.count === 0
                        ? 0
                        : Math.max(
                            1,
                            Math.min(
                              BLOCK_ROWS,
                              Math.ceil(
                                (bucket.count / maxBucketCount) * BLOCK_ROWS
                              )
                            )
                          );
                    const isActive = bucket.monthKey === activeMonthKey;

                    return (
                      <button
                        key={bucket.monthKey}
                        type="button"
                        onClick={() => setSelectedMonthKey(bucket.monthKey)}
                        onMouseEnter={() =>
                          setSelectedMonthKey(bucket.monthKey)
                        }
                        className="group relative flex flex-col items-center gap-1.5 pt-7 text-left focus:outline-none"
                      >
                        {isActive ? (
                          <span className="absolute -top-0.5 left-1/2 z-10 -translate-x-1/2 rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-white shadow-sm">
                            {bucket.count} due
                            {bucket.urgentCount > 0
                              ? ` · ${bucket.urgentCount} urgent`
                              : ""}
                          </span>
                        ) : null}

                        <div className="flex w-full flex-col-reverse gap-1.5">
                          {Array.from({ length: BLOCK_ROWS }, (_, rowIdx) => {
                            const isFilled = rowIdx < filledBlocks;
                            return (
                              <span
                                key={rowIdx}
                                className={cn(
                                  "h-5 w-full rounded-[5px] transition-colors sm:h-6",
                                  isFilled
                                    ? isActive
                                      ? "bg-primary shadow-xs"
                                      : "bg-primary/85 group-hover:bg-primary"
                                    : "bg-slate-200/75"
                                )}
                              />
                            );
                          })}
                        </div>

                        <span
                          className={cn(
                            "mt-1 text-xs font-medium",
                            isActive
                              ? "font-semibold text-slate-950"
                              : "text-slate-500"
                          )}
                        >
                          {bucket.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Bottom-left Bento: Active Expiries */}
          <Card className="rounded-2xl border-slate-200/80 bg-white shadow-xs">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
              <div>
                <CardTitle className="font-heading text-lg font-semibold text-slate-950">
                  Active Expiries ({filteredItems.length})
                </CardTitle>
                <CardDescription>
                  Ordered soonest first — renew directly or open full details
                </CardDescription>
              </div>
              <Link
                href="/items"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                All items
                <ArrowRightIcon className="size-3.5" />
              </Link>
            </CardHeader>

            <CardContent className="p-0">
              {filteredItems.length === 0 ? (
                <div className="border-t border-slate-100 px-6 py-10 text-center text-sm text-slate-500">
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
                      <span className="font-medium text-slate-900">
                        Add item
                      </span>{" "}
                      to start tracking expiries.
                    </>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border-t border-slate-100">
                  {filteredItems.map((item) => {
                    const visual = getCategoryVisual(item.categoryName);
                    const Icon = visual.icon;

                    return (
                      <div
                        key={item.id}
                        className="flex flex-col gap-3 px-6 py-4 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between"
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
                              {item.idLast4 ? (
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
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                              <span>Owner: {item.ownerName}</span>
                              <span className="font-mono text-slate-600 tabular-nums">
                                Expires {item.expiryDate}
                              </span>
                              {item.watcherNames.length > 0 ? (
                                <span>
                                  Watchers: {item.watcherNames.join(", ")}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                          <ExpiryBadge
                            expiryDate={item.expiryDate}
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
                            onClick={() => {
                              setEditingItem(item);
                              setFormOpen(true);
                            }}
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
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Categories Overview + Renewal Readiness / Recent Renewals */}
        <div className="space-y-6">
          <Card className="rounded-2xl border-slate-200/80 bg-white shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
              <div>
                <CardTitle className="font-heading text-lg font-semibold text-slate-950">
                  Categories Overview
                </CardTitle>
                <CardDescription>
                  Active volume by document type
                </CardDescription>
              </div>
              {isAdmin ? (
                <Link
                  href="/categories"
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Manage
                </Link>
              ) : null}
            </CardHeader>
            <CardContent className="divide-y divide-slate-100">
              {categoryBreakdown.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">
                  No categories configured yet.
                </p>
              ) : (
                categoryBreakdown.slice(0, 5).map((entry) => {
                  const visual = getCategoryVisual(entry.categoryName);
                  const Icon = visual.icon;
                  return (
                    <div
                      key={entry.categoryId}
                      className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={cn(
                            "flex size-10 shrink-0 items-center justify-center rounded-xl",
                            visual.tileClass
                          )}
                        >
                          <Icon className="size-4.5" />
                        </div>
                        <div>
                          <p className="text-xs font-medium text-slate-500">
                            {entry.categoryName}
                          </p>
                          <p className="font-heading text-xl font-bold text-slate-950 tabular-nums">
                            {entry.totalCount}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        {entry.urgentCount > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">
                            +{entry.urgentCount} urgent
                          </span>
                        ) : entry.nextExpiryDate ? (
                          <span className="font-mono text-xs text-slate-500 tabular-nums">
                            Next {entry.nextExpiryDate}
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

          <Card className="rounded-2xl border-slate-200/80 bg-white shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="font-heading text-lg font-semibold text-slate-950">
                Recent Renewals
              </CardTitle>
              <CardDescription>
                Latest renewal history recorded in household vault
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Electric-lime forecast bar strip */}
              <div className="space-y-2 rounded-xl bg-slate-50/80 p-3.5">
                {forecastBuckets.map((bucket) => {
                  const widthPercent =
                    bucket.count > 0
                      ? Math.max(
                          14,
                          Math.round((bucket.count / maxBucketCount) * 100)
                        )
                      : 6;
                  return (
                    <div
                      key={bucket.monthKey}
                      className="grid grid-cols-[minmax(0,1fr)_32px] items-center gap-2.5 text-[11px]"
                    >
                      <div className="h-2.5 overflow-hidden rounded-full bg-slate-200/75">
                        <div
                          className={cn(
                            "h-full rounded-full transition-all",
                            bucket.count > 0 ? "bg-[#c8eb3c]" : "bg-slate-200"
                          )}
                          style={{ width: `${widthPercent}%` }}
                        />
                      </div>
                      <span className="text-right font-medium text-slate-500">
                        {bucket.label}
                      </span>
                    </div>
                  );
                })}
              </div>

              {recentRenewals.length === 0 ? (
                <p className="py-2 text-center text-sm text-slate-500">
                  No renewals recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {recentRenewals.slice(0, 5).map((renewal) => (
                    <div
                      key={renewal.id}
                      className="flex items-center justify-between gap-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900">
                          {renewal.itemTitle}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {renewal.oldExpiry} → {renewal.newExpiry}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-slate-400">
                        {renewal.renewedAt.slice(0, 10)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <Link
                href="/items"
                className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
              >
                <span className="inline-flex items-center gap-2">
                  <SparklesIcon className="size-3.5 text-primary" />
                  Manage full household inventory
                </span>
                <ArrowRightIcon className="size-3.5 text-slate-500" />
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>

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
