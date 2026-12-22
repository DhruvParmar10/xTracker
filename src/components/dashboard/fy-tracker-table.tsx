"use client";

import {
  Fragment,
  useMemo,
  useState,
  type PointerEvent,
  type KeyboardEvent,
} from "react";
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsDownUpIcon,
  ChevronsUpDownIcon,
  GripVerticalIcon,
  PencilIcon,
  RefreshCwIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDisplayDate } from "@/lib/dates";
import { getCategoryVisual } from "@/lib/items/category-visuals";
import {
  formatInr,
  formatInrNumber,
  getCompactCategoryLabel,
  getFrequencyShortLabel,
  stripOwnerPrefix,
  type FinancialYearMatrix,
  type FyCellEntry,
} from "@/lib/items/financial-year";
import type { ItemListRecord } from "@/lib/items/queries";
import { cn } from "cn";

type FyTrackerTableProps = {
  matrix: FinancialYearMatrix;
  currentFyStartYear: number;
  onPrevFy: () => void;
  onNextFy: () => void;
  onResetFy: () => void;
  onEditItem: (item: ItemListRecord) => void;
  onRenewItem: (item: ItemListRecord) => void;
  onReorderMembers?: (orderedMemberIds: string[]) => void;
  isReordering?: boolean;
};

function moveArrayItem<T>(
  list: ReadonlyArray<T>,
  from: number,
  to: number
): T[] {
  const next = [...list];
  const [moved] = next.splice(from, 1);
  if (moved !== undefined) {
    next.splice(to, 0, moved);
  }
  return next;
}

function describeCellEvent(entry: FyCellEntry): string {
  if (entry.eventKind === "maturity") {
    return `Maturity ${formatDisplayDate(entry.expiryDate)}`;
  }
  if (entry.eventKind === "last_premium") {
    const maturityNote = entry.maturityDate
      ? ` · Maturity ${formatDisplayDate(entry.maturityDate)}`
      : "";
    return `Last premium due ${formatDisplayDate(entry.expiryDate)}${maturityNote}`;
  }
  if (entry.isAnchorExpiry) {
    return `Due ${formatDisplayDate(entry.expiryDate)}`;
  }
  return getFrequencyShortLabel(entry.paymentFrequency);
}

function buildSummaryTooltip(entries: ReadonlyArray<FyCellEntry>): string {
  return entries
    .map((entry) => {
      const amountPart =
        entry.amount !== null ? ` · ${formatInr(entry.amount)}` : "";
      return `${entry.title}${amountPart} (${describeCellEvent(entry)})`;
    })
    .join("\n");
}

function cellUrgencyBg(urgentCount: number, amberCount: number): string {
  if (urgentCount > 0) return "bg-red-50/80 text-red-900";
  if (amberCount > 0) return "bg-amber-50/80 text-amber-900";
  return "";
}

export function FyTrackerTable({
  matrix,
  currentFyStartYear,
  onPrevFy,
  onNextFy,
  onResetFy,
  onEditItem,
  onRenewItem,
  onReorderMembers,
  isReordering = false,
}: FyTrackerTableProps) {
  const [expandedMemberIds, setExpandedMemberIds] = useState<Set<string>>(
    () => new Set()
  );
  const [draggingMemberId, setDraggingMemberId] = useState<string | null>(null);
  const [dragOverMemberId, setDragOverMemberId] = useState<string | null>(null);

  const memberOrder = useMemo(
    () => matrix.people.map((p) => p.memberId),
    [matrix.people]
  );

  const canReorder = Boolean(onReorderMembers) && matrix.people.length > 1;

  function commitMove(fromId: string, toId: string) {
    if (!onReorderMembers || fromId === toId) {
      return;
    }
    const fromIndex = memberOrder.indexOf(fromId);
    const toIndex = memberOrder.indexOf(toId);
    if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) {
      return;
    }
    onReorderMembers(moveArrayItem(memberOrder, fromIndex, toIndex));
  }

  function handleGripPointerDown(
    event: PointerEvent<HTMLButtonElement>,
    memberId: string
  ) {
    if (!canReorder || isReordering) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;

    event.stopPropagation();
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraggingMemberId(memberId);
    setDragOverMemberId(memberId);
  }

  function handleGripPointerMove(event: PointerEvent<HTMLButtonElement>) {
    if (!draggingMemberId) return;
    const target = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>("[data-member-row]");
    const overId = target?.dataset.memberRow;
    if (overId && memberOrder.includes(overId)) {
      setDragOverMemberId(overId);
    }
  }

  function finishPointerDrag(event: PointerEvent<HTMLButtonElement>) {
    if (!draggingMemberId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (dragOverMemberId && dragOverMemberId !== draggingMemberId) {
      commitMove(draggingMemberId, dragOverMemberId);
    }
    setDraggingMemberId(null);
    setDragOverMemberId(null);
  }

  function handleGripKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    memberId: string
  ) {
    if (!canReorder || isReordering) return;
    const index = memberOrder.indexOf(memberId);
    if (index === -1) return;

    if (event.key === "ArrowUp" && index > 0) {
      event.preventDefault();
      event.stopPropagation();
      commitMove(memberId, memberOrder[index - 1]);
    } else if (event.key === "ArrowDown" && index < memberOrder.length - 1) {
      event.preventDefault();
      event.stopPropagation();
      commitMove(memberId, memberOrder[index + 1]);
    }
  }

  const expandableMemberIds = useMemo(
    () => matrix.people.filter((p) => p.itemCount > 0).map((p) => p.memberId),
    [matrix.people]
  );

  const allExpanded =
    expandableMemberIds.length > 0 &&
    expandableMemberIds.every((id) => expandedMemberIds.has(id));

  function toggleMember(memberId: string) {
    setExpandedMemberIds((prev) => {
      const next = new Set(prev);
      if (next.has(memberId)) {
        next.delete(memberId);
      } else {
        next.add(memberId);
      }
      return next;
    });
  }

  function toggleAll() {
    if (allExpanded) {
      setExpandedMemberIds(new Set());
    } else {
      setExpandedMemberIds(new Set(expandableMemberIds));
    }
  }

  const isCurrentFy = matrix.fyStartYear === currentFyStartYear;

  return (
    <Card className="flex h-full flex-col gap-0 overflow-hidden rounded-2xl border-slate-200/80 bg-white py-0 shadow-xs">
      <CardHeader className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="font-heading text-lg font-semibold text-slate-950">
            {matrix.fyLabel} Tracker
          </CardTitle>
          <span className="rounded-full border border-slate-200/80 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
            {matrix.fyShortRange}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-full border border-slate-200/90 bg-slate-50/80 p-0.5 shadow-xs">
            <button
              type="button"
              onClick={onPrevFy}
              aria-label="Previous financial year"
              className="inline-flex size-7 items-center justify-center rounded-full text-slate-600 transition hover:bg-white hover:text-slate-950"
            >
              <ChevronLeftIcon className="size-4" />
            </button>
            <span className="min-w-[96px] px-2.5 text-center font-mono text-xs font-semibold text-slate-900 tabular-nums">
              {matrix.fyLabel}
            </span>
            <button
              type="button"
              onClick={onNextFy}
              aria-label="Next financial year"
              className="inline-flex size-7 items-center justify-center rounded-full text-slate-600 transition hover:bg-white hover:text-slate-950"
            >
              <ChevronRightIcon className="size-4" />
            </button>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onResetFy}
            disabled={isCurrentFy}
            className="h-8 w-[92px] justify-center rounded-full border-slate-200/90 bg-white px-3 text-xs disabled:opacity-45"
          >
            Current FY
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={toggleAll}
            disabled={expandableMemberIds.length === 0}
            className="h-8 w-[116px] justify-center rounded-full border-slate-200/90 bg-white px-3 text-xs disabled:opacity-45"
          >
            {allExpanded ? (
              <>
                <ChevronsDownUpIcon className="size-3.5" />
                Collapse all
              </>
            ) : (
              <>
                <ChevronsUpDownIcon className="size-3.5" />
                Expand all
              </>
            )}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col p-0">
        {matrix.people.length === 0 ? (
          <div className="flex flex-1 items-center justify-center px-6 py-16 text-center text-sm text-slate-500">
            No household members added yet.
          </div>
        ) : (
          <div className="relative flex w-full flex-1 flex-col overflow-x-auto">
            <table className="h-full w-full min-w-[970px] table-fixed border-collapse text-[13px]">
              <thead>
                <tr className="h-11 border-b border-slate-200 bg-slate-100/80 text-[11px] font-semibold tracking-wider text-slate-600 uppercase">
                  <th className="sticky left-0 z-20 w-9 border-r border-slate-200/80 bg-slate-100 px-1 py-3 text-center">
                    Sr
                  </th>
                  <th className="sticky left-9 z-20 w-[210px] border-r border-slate-200 bg-slate-100 px-3 py-3 text-left shadow-[2px_0_4px_-2px_rgba(15,23,42,0.08)]">
                    Name
                  </th>
                  {matrix.months.map((slot) => {
                    const isCurrent = slot.monthKey === matrix.currentMonthKey;
                    return (
                      <th
                        key={slot.monthKey}
                        title={`${slot.label} ${slot.year}`}
                        className={cn(
                          "border-r border-slate-200/70 px-1.5 py-3 text-right whitespace-nowrap",
                          isCurrent && "bg-blue-100/80 text-blue-900"
                        )}
                      >
                        <span className="inline-flex items-center justify-end gap-1">
                          {isCurrent ? (
                            <span
                              className="size-1.5 rounded-full bg-primary"
                              aria-label="Current month"
                            />
                          ) : null}
                          {slot.shortLabel}
                        </span>
                      </th>
                    );
                  })}
                  <th className="sticky right-0 z-20 w-[92px] border-l border-slate-200 bg-slate-100 px-3 py-3 text-right shadow-[-2px_0_4px_-2px_rgba(15,23,42,0.08)]">
                    Total (₹)
                  </th>
                </tr>
              </thead>

              <tbody>
                {matrix.people.map((person, personIndex) => {
                  const isExpanded = expandedMemberIds.has(person.memberId);
                  const hasItems = person.itemCount > 0;
                  const isDragging = draggingMemberId === person.memberId;
                  const draggingIndex = draggingMemberId
                    ? memberOrder.indexOf(draggingMemberId)
                    : -1;
                  const isDropTarget =
                    Boolean(draggingMemberId) &&
                    dragOverMemberId === person.memberId &&
                    draggingMemberId !== person.memberId;
                  const dropIndicatorClass = isDropTarget
                    ? draggingIndex > personIndex
                      ? "border-t-2 border-t-primary"
                      : "border-b-2 border-b-primary"
                    : "";

                  return (
                    <Fragment key={person.memberId}>
                      <tr
                        data-member-row={person.memberId}
                        onClick={() => {
                          if (hasItems && !draggingMemberId) {
                            toggleMember(person.memberId);
                          }
                        }}
                        className={cn(
                          "group border-b border-slate-200/80 transition-colors",
                          hasItems
                            ? "cursor-pointer bg-white hover:bg-blue-50/40"
                            : "bg-slate-50/40 text-slate-400",
                          isDragging && "opacity-50"
                        )}
                      >
                        <td
                          className={cn(
                            "sticky left-0 z-10 border-r border-slate-200/80 px-2 py-5 text-center font-mono text-xs tabular-nums",
                            hasItems
                              ? "bg-white text-slate-500 group-hover:bg-blue-50/40"
                              : "bg-slate-50 text-slate-400",
                            dropIndicatorClass
                          )}
                        >
                          {person.sr}
                        </td>

                        <td
                          className={cn(
                            "sticky left-9 z-10 border-r border-slate-200 px-3.5 py-5 shadow-[2px_0_4px_-2px_rgba(15,23,42,0.06)]",
                            hasItems
                              ? "bg-white group-hover:bg-blue-50/40"
                              : "bg-slate-50",
                            dropIndicatorClass
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              {canReorder ? (
                                <button
                                  type="button"
                                  aria-label={`Drag to reorder ${person.memberName}`}
                                  title="Drag to reorder (or press Arrow Up / Down)"
                                  disabled={isReordering}
                                  onClick={(event) => event.stopPropagation()}
                                  onPointerDown={(event) =>
                                    handleGripPointerDown(
                                      event,
                                      person.memberId
                                    )
                                  }
                                  onPointerMove={handleGripPointerMove}
                                  onPointerUp={finishPointerDrag}
                                  onPointerCancel={finishPointerDrag}
                                  onKeyDown={(event) =>
                                    handleGripKeyDown(event, person.memberId)
                                  }
                                  className="inline-flex size-5 shrink-0 touch-none cursor-grab items-center justify-center rounded text-slate-300 transition select-none hover:bg-slate-100 hover:text-slate-600 focus-visible:text-primary focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none active:cursor-grabbing disabled:cursor-wait"
                                >
                                  <GripVerticalIcon className="size-3.5" />
                                </button>
                              ) : null}
                              {hasItems ? (
                                isExpanded ? (
                                  <ChevronDownIcon className="size-3.5 shrink-0 text-primary" />
                                ) : (
                                  <ChevronRightIcon className="size-3.5 shrink-0 text-slate-400 group-hover:text-slate-700" />
                                )
                              ) : (
                                <span className="size-3.5 shrink-0" />
                              )}
                              <span
                                className={cn(
                                  "truncate text-sm font-semibold",
                                  hasItems
                                    ? "text-slate-900"
                                    : "font-medium text-slate-400"
                                )}
                              >
                                {person.memberName}
                              </span>
                            </div>

                            <div className="flex shrink-0 items-center gap-1">
                              {person.urgentCount > 0 ? (
                                <span
                                  className="size-2 rounded-full bg-red-500"
                                  title={`${person.urgentCount} urgent item(s)`}
                                />
                              ) : null}
                              {hasItems ? (
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600 tabular-nums">
                                  {person.itemCount}
                                </span>
                              ) : (
                                <span className="text-[10px] text-slate-400">
                                  Clear
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {matrix.months.map((slot) => {
                          const cell = person.monthTotals[slot.monthKey];
                          const isCurrent =
                            slot.monthKey === matrix.currentMonthKey;
                          const hasEntries = cell && cell.count > 0;
                          const nonAmountEntries = hasEntries
                            ? cell.entries.filter(
                                (e) => e.amount === null || e.amount <= 0
                              )
                            : [];
                          const urgencyBg = hasEntries
                            ? cellUrgencyBg(cell.urgentCount, cell.amberCount)
                            : "";

                          return (
                            <td
                              key={slot.monthKey}
                              title={
                                hasEntries
                                  ? buildSummaryTooltip(cell.entries)
                                  : undefined
                              }
                              className={cn(
                                "border-r border-slate-100 px-1.5 py-5 text-right align-middle font-mono text-[13px] tabular-nums",
                                isCurrent && !urgencyBg && "bg-blue-50/40",
                                urgencyBg,
                                dropIndicatorClass
                              )}
                            >
                              {hasEntries ? (
                                <div className="flex flex-col items-end gap-0.5">
                                  {cell.amount > 0 ? (
                                    <span className="font-semibold text-slate-900">
                                      {formatInrNumber(cell.amount)}
                                    </span>
                                  ) : null}
                                  {nonAmountEntries.length > 0 ? (
                                    <span className="inline-flex flex-col items-end gap-0.5">
                                      {nonAmountEntries
                                        .slice(0, 2)
                                        .map((entry) => {
                                          const visual = getCategoryVisual(
                                            entry.categoryName,
                                            entry.categoryIcon
                                          );
                                          return (
                                            <span
                                              key={`${entry.itemId}-${slot.monthKey}`}
                                              className={cn(
                                                "inline-flex items-center rounded border px-1.5 py-0.5 font-sans text-[10px] leading-none font-semibold",
                                                entry.band === "red"
                                                  ? "border-red-200 bg-red-100 text-red-700"
                                                  : entry.band === "amber"
                                                    ? "border-amber-200 bg-amber-100 text-amber-800"
                                                    : visual.badgeClass
                                              )}
                                            >
                                              {entry.eventKind === "maturity"
                                                ? "Maturity"
                                                : getCompactCategoryLabel(
                                                    entry.categoryName,
                                                    stripOwnerPrefix(
                                                      entry.title,
                                                      person.memberName
                                                    )
                                                  )}
                                            </span>
                                          );
                                        })}
                                      {nonAmountEntries.length > 2 ? (
                                        <span className="font-sans text-[9px] font-medium text-slate-500">
                                          +{nonAmountEntries.length - 2}
                                        </span>
                                      ) : null}
                                    </span>
                                  ) : null}
                                </div>
                              ) : (
                                <span className="text-slate-200">·</span>
                              )}
                            </td>
                          );
                        })}

                        <td
                          className={cn(
                            "sticky right-0 z-10 border-l border-slate-200 px-3 py-5 text-right font-mono text-[13px] font-bold tabular-nums shadow-[-2px_0_4px_-2px_rgba(15,23,42,0.06)]",
                            hasItems
                              ? "bg-white text-slate-950 group-hover:bg-blue-50/40"
                              : "bg-slate-50 text-slate-400",
                            dropIndicatorClass
                          )}
                        >
                          {person.rowTotalAmount > 0 ? (
                            formatInr(person.rowTotalAmount)
                          ) : hasItems ? (
                            <span className="font-sans text-[10px] font-medium text-slate-500">
                              {person.eventCount} due
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>

                      {isExpanded
                        ? person.itemRows.map((itemRow) => {
                            const { item } = itemRow;
                            const visual = getCategoryVisual(
                              item.categoryName,
                              item.categoryIcon
                            );
                            const Icon = visual.icon;

                            return (
                              <tr
                                key={item.id}
                                className="group/sub border-b border-slate-100 bg-slate-50/70 transition-colors hover:bg-blue-50/35"
                              >
                                <td className="sticky left-0 z-10 border-r border-slate-200/70 bg-slate-50 px-2 py-3 text-center text-xs text-slate-400 group-hover/sub:bg-blue-50/35">
                                  ↳
                                </td>

                                <td className="sticky left-9 z-10 border-r border-slate-200 bg-slate-50 px-2.5 py-3 pl-3.5 shadow-[2px_0_4px_-2px_rgba(15,23,42,0.05)] group-hover/sub:bg-blue-50/35">
                                  <div className="flex items-center justify-between gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => onEditItem(item)}
                                      className="flex min-w-0 items-center gap-1.5 text-left"
                                      title={`${item.title} · Expires ${formatDisplayDate(item.expiryDate)}`}
                                    >
                                      <span
                                        className={cn(
                                          "flex size-6 shrink-0 items-center justify-center rounded-md",
                                          visual.tileClass
                                        )}
                                      >
                                        <Icon className="size-3.5" />
                                      </span>
                                      <span className="line-clamp-2 text-xs leading-snug font-medium text-slate-700 hover:text-primary">
                                        {stripOwnerPrefix(
                                          item.title,
                                          person.memberName
                                        )}
                                      </span>
                                    </button>
                                    <div className="flex shrink-0 items-center gap-0.5">
                                      {item.paymentFrequency !== "one_time" ? (
                                        <span className="rounded bg-white px-1 py-0.5 text-[9px] font-semibold text-slate-500 ring-1 ring-slate-200/80 group-hover/sub:hidden group-focus-within/sub:hidden">
                                          {getFrequencyShortLabel(
                                            item.paymentFrequency
                                          )}
                                        </span>
                                      ) : null}
                                      <div className="hidden items-center gap-0.5 group-hover/sub:flex group-focus-within/sub:flex">
                                        <button
                                          type="button"
                                          onClick={() => onRenewItem(item)}
                                          title="Mark renewed"
                                          aria-label={`Renew ${item.title}`}
                                          className="rounded p-0.5 text-slate-400 hover:bg-white hover:text-slate-900"
                                        >
                                          <RefreshCwIcon className="size-3" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => onEditItem(item)}
                                          title="Edit item"
                                          aria-label={`Edit ${item.title}`}
                                          className="rounded p-0.5 text-slate-400 hover:bg-white hover:text-slate-900"
                                        >
                                          <PencilIcon className="size-3" />
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                </td>

                                {matrix.months.map((slot) => {
                                  const cell =
                                    itemRow.monthCells[slot.monthKey];
                                  const isCurrent =
                                    slot.monthKey === matrix.currentMonthKey;

                                  return (
                                    <td
                                      key={slot.monthKey}
                                      title={
                                        cell
                                          ? `${item.title}${cell.amount !== null ? ` · ${formatInr(cell.amount)}` : ""} · ${describeCellEvent(cell)}`
                                          : undefined
                                      }
                                      className={cn(
                                        "border-r border-slate-100 px-1.5 py-3 text-right font-mono text-xs tabular-nums",
                                        isCurrent && "bg-blue-50/30"
                                      )}
                                    >
                                      {cell ? (
                                        cell.amount !== null &&
                                        cell.amount > 0 ? (
                                          <button
                                            type="button"
                                            onClick={() => onEditItem(item)}
                                            className={cn(
                                              "inline-block rounded px-1 py-0.5 font-medium transition hover:ring-1 hover:ring-primary/40",
                                              cell.isAnchorExpiry &&
                                                cell.band === "red"
                                                ? "bg-red-100 text-red-800"
                                                : cell.isAnchorExpiry &&
                                                    cell.band === "amber"
                                                  ? "bg-amber-100 text-amber-800"
                                                  : cell.isAnchorExpiry
                                                    ? "bg-white text-slate-900 ring-1 ring-slate-200"
                                                    : "text-slate-600"
                                            )}
                                          >
                                            {formatInrNumber(cell.amount)}
                                          </button>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => onEditItem(item)}
                                            className={cn(
                                              "inline-flex flex-col items-center rounded-lg border px-1.5 py-0.5 font-sans leading-tight transition hover:ring-1 hover:ring-primary/40",
                                              cell.band === "red"
                                                ? "border-red-200 bg-red-100 text-red-800"
                                                : cell.band === "amber"
                                                  ? "border-amber-200 bg-amber-100 text-amber-800"
                                                  : visual.badgeClass
                                            )}
                                          >
                                            <span className="text-[10px] font-semibold">
                                              {cell.eventKind === "maturity"
                                                ? "Maturity"
                                                : getCompactCategoryLabel(
                                                    cell.categoryName,
                                                    stripOwnerPrefix(
                                                      item.title,
                                                      person.memberName
                                                    )
                                                  )}
                                            </span>
                                            <span className="font-mono text-[10px] opacity-80">
                                              {formatDisplayDate(
                                                cell.expiryDate
                                              ).slice(0, 5)}
                                            </span>
                                          </button>
                                        )
                                      ) : null}
                                    </td>
                                  );
                                })}

                                <td className="sticky right-0 z-10 border-l border-slate-200 bg-slate-50 px-3 py-3 text-right font-mono text-xs font-semibold text-slate-700 tabular-nums shadow-[-2px_0_4px_-2px_rgba(15,23,42,0.05)] group-hover/sub:bg-blue-50/35">
                                  {itemRow.rowTotalAmount > 0 ? (
                                    formatInr(itemRow.rowTotalAmount)
                                  ) : (
                                    <span className="font-sans text-[10px] font-normal text-slate-400">
                                      —
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        : null}
                    </Fragment>
                  );
                })}
              </tbody>

              <tfoot>
                <tr className="h-14 border-t-2 border-slate-300 bg-slate-100 text-[13px] font-bold text-slate-950">
                  <td className="sticky left-0 z-20 border-r border-slate-200/80 bg-slate-100 px-2 py-4 text-center" />
                  <td className="sticky left-9 z-20 border-r border-slate-200 bg-slate-100 px-3.5 py-4 text-left tracking-wide uppercase shadow-[2px_0_4px_-2px_rgba(15,23,42,0.08)]">
                    Total
                  </td>
                  {matrix.months.map((slot) => {
                    const col = matrix.monthColumnTotals[slot.monthKey];
                    const isCurrent = slot.monthKey === matrix.currentMonthKey;
                    return (
                      <td
                        key={slot.monthKey}
                        className={cn(
                          "border-r border-slate-200/70 px-1.5 py-4 text-right font-mono tabular-nums",
                          isCurrent && "bg-blue-100/80 text-blue-950"
                        )}
                      >
                        {col && col.amount > 0 ? (
                          <div>
                            <div>{formatInrNumber(col.amount)}</div>
                            {col.count > 0 ? (
                              <div className="font-sans text-[10px] font-medium text-slate-500">
                                {col.count} due
                              </div>
                            ) : null}
                          </div>
                        ) : col && col.count > 0 ? (
                          <span className="font-sans text-[11px] font-semibold text-slate-600">
                            {col.count} due
                          </span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                    );
                  })}
                  <td className="sticky right-0 z-20 border-l border-slate-200 bg-slate-900 px-3 py-4 text-right font-mono text-white tabular-nums shadow-[-2px_0_4px_-2px_rgba(15,23,42,0.12)]">
                    {formatInr(matrix.grandTotalAmount)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
