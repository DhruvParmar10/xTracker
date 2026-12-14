"use client";

import { useRef } from "react";
import { CalendarIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  formatDisplayDate,
  isValidIsoDate,
  parseDisplayDateToIso,
} from "@/lib/dates";
import { cn } from "cn";

type DateInputProps = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  min?: string;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  "aria-label"?: string;
};

function formatTypedDateInput(raw: string, previousDisplay: string): string {
  const sanitized = raw.replace(/\//g, "-").replace(/[^\d-]/g, "");
  const isAdding = sanitized.length > previousDisplay.length;

  // Allow typing digits continuously (e.g. 14122030 -> 14-12-2030) when adding characters.
  if (isAdding && !sanitized.includes("-")) {
    const digits = sanitized.slice(0, 8);
    if (digits.length > 4) {
      return `${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4)}`;
    }
    if (digits.length > 2) {
      return `${digits.slice(0, 2)}-${digits.slice(2)}`;
    }
    return digits;
  }

  if (isAdding) {
    const digitsOnly = sanitized.replace(/-/g, "").slice(0, 8);
    if (digitsOnly.length === 2 && sanitized.length === 2) {
      return `${digitsOnly}-`;
    }
    if (digitsOnly.length === 4 && sanitized.length === 5) {
      return `${digitsOnly.slice(0, 2)}-${digitsOnly.slice(2, 4)}-`;
    }
  }

  return sanitized.slice(0, 10);
}

/**
 * Locale-independent `DD-MM-YYYY` date input with an optional native calendar picker.
 * Stores canonical `YYYY-MM-DD` strings when a complete valid date is entered.
 */
export function DateInput({
  id,
  value,
  onChange,
  onBlur,
  min,
  disabled,
  placeholder = "DD-MM-YYYY",
  className,
  "aria-label": ariaLabel,
}: DateInputProps) {
  const pickerRef = useRef<HTMLInputElement>(null);

  const trimmed = value.trim();
  const isoValue = isValidIsoDate(trimmed) ? trimmed : "";
  const displayValue = isoValue ? formatDisplayDate(isoValue) : value;

  function handleTextChange(event: React.ChangeEvent<HTMLInputElement>) {
    const raw = event.target.value;
    const rawTrimmed = raw.trim();

    if (rawTrimmed === "") {
      onChange("");
      return;
    }

    if (isValidIsoDate(rawTrimmed)) {
      onChange(rawTrimmed);
      return;
    }

    const nextDisplay = formatTypedDateInput(raw, displayValue);
    const parsedIso = parseDisplayDateToIso(nextDisplay);
    onChange(parsedIso ?? nextDisplay);
  }

  function openCalendarPicker() {
    const picker = pickerRef.current;
    if (!picker || disabled) return;
    if (typeof picker.showPicker === "function") {
      try {
        picker.showPicker();
        return;
      } catch {
        // Fallback to click if showPicker throws in older browsers.
      }
    }
    picker.click();
  }

  return (
    <div className="relative">
      <Input
        id={id}
        type="text"
        inputMode="numeric"
        maxLength={10}
        value={displayValue}
        onChange={handleTextChange}
        onBlur={onBlur}
        disabled={disabled}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={cn("pr-9 font-mono tabular-nums", className)}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={openCalendarPicker}
        aria-label="Open calendar date picker"
        className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:pointer-events-none disabled:opacity-50"
      >
        <CalendarIcon className="size-4" />
      </button>
      <input
        ref={pickerRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled}
        min={min}
        value={isoValue}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        className="pointer-events-none absolute right-2 bottom-0 h-0 w-0 opacity-0"
      />
    </div>
  );
}
