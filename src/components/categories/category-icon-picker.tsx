"use client";

import { useMemo, useState } from "react";
import { SearchIcon, SparklesIcon, XIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  CATEGORY_ICON_OPTIONS,
  getCategoryVisual,
  type CategoryIconKey,
} from "@/lib/items/category-visuals";
import { cn } from "cn";

type CategoryIconPickerProps = {
  value: CategoryIconKey | null | undefined;
  onChange: (value: CategoryIconKey | null) => void;
  categoryName: string;
};

export function CategoryIconPicker({
  value,
  onChange,
  categoryName,
}: CategoryIconPickerProps) {
  const [search, setSearch] = useState("");

  const previewVisual = getCategoryVisual(categoryName, value);
  const PreviewIcon = previewVisual.icon;

  const selectedOption = useMemo(
    () => CATEGORY_ICON_OPTIONS.find((opt) => opt.key === value) ?? null,
    [value]
  );

  const filteredOptions = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) {
      return CATEGORY_ICON_OPTIONS;
    }
    return CATEGORY_ICON_OPTIONS.filter(
      (opt) =>
        opt.label.toLowerCase().includes(query) ||
        opt.key.toLowerCase().includes(query) ||
        opt.keywords.toLowerCase().includes(query)
    );
  }, [search]);

  return (
    <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/50 p-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-xl transition-colors",
              previewVisual.tileClass
            )}
          >
            <PreviewIcon className="size-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-slate-900">
              {selectedOption ? selectedOption.label : "Auto (default)"}
            </p>
            <p className="truncate text-[11px] text-slate-500">
              {selectedOption
                ? "Custom icon selected"
                : "Matched automatically from category name"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onChange(null)}
          aria-pressed={!value}
          className={cn(
            "inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition",
            !value
              ? "border-primary bg-primary text-primary-foreground"
              : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
          )}
        >
          <SparklesIcon className="size-3" />
          Auto
        </button>
      </div>

      <div className="relative">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-slate-400" />
        <Input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search icons (e.g. car, card, home)…"
          aria-label="Search category icons"
          className="h-8 bg-white pr-8 pl-8 text-xs"
        />
        {search ? (
          <button
            type="button"
            onClick={() => setSearch("")}
            aria-label="Clear icon search"
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <XIcon className="size-3" />
          </button>
        ) : null}
      </div>

      {filteredOptions.length === 0 ? (
        <p className="py-4 text-center text-xs text-slate-500">
          No icons match &ldquo;{search}&rdquo;.
        </p>
      ) : (
        <div
          role="group"
          aria-label="Category icon options"
          className="grid max-h-40 grid-cols-6 gap-1.5 overflow-y-auto p-0.5 sm:grid-cols-10"
        >
          {filteredOptions.map((option) => {
            const Icon = option.icon;
            const isSelected = value === option.key;
            return (
              <button
                key={option.key}
                type="button"
                title={option.label}
                aria-label={option.label}
                aria-pressed={isSelected}
                onClick={() => onChange(option.key)}
                className={cn(
                  "flex size-9 items-center justify-center rounded-lg border transition",
                  isSelected
                    ? cn(
                        "border-primary ring-2 ring-primary/30",
                        previewVisual.tileClass
                      )
                    : "border-slate-200/80 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-950"
                )}
              >
                <Icon className="size-4" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
