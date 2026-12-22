import { isValidIsoDate, normalizeDateInputToIso } from "@/lib/dates";
import { isLicCategoryName } from "@/lib/items/financial-year";
import type {
  CategoryOption,
  ItemListRecord,
  MemberOption,
} from "@/lib/items/queries";
import { buildItemTitle } from "@/lib/items/title";
import {
  ID_LAST4_REGEX,
  itemFormSchema,
  type ItemFormValues,
  type PaymentFrequency,
} from "@/lib/validations/item";

export const CSV_MAX_FILE_BYTES = 1_000_000;
export const CSV_MAX_ROWS = 500;

export const CSV_TEMPLATE_HEADERS = [
  "owner",
  "category",
  "title",
  "id_last4",
  "issue_date",
  "expiry_date",
  "amount",
  "payment_frequency",
  "last_premium_due_date",
  "offsets_override",
  "watchers",
  "notes",
] as const;

type CanonicalHeader = (typeof CSV_TEMPLATE_HEADERS)[number];

const HEADER_ALIASES: Record<string, CanonicalHeader> = {
  owner: "owner",
  owner_name: "owner",
  member: "owner",
  holder: "owner",
  category: "category",
  category_name: "category",
  type: "category",
  title: "title",
  name: "title",
  item_title: "title",
  item: "title",
  id_last4: "id_last4",
  last4: "id_last4",
  last_4: "id_last4",
  id_last_4: "id_last4",
  issue_date: "issue_date",
  issued: "issue_date",
  start_date: "issue_date",
  expiry_date: "expiry_date",
  maturity_date: "expiry_date",
  due_date: "expiry_date",
  expires: "expiry_date",
  amount: "amount",
  premium: "amount",
  premium_amount: "amount",
  payment_frequency: "payment_frequency",
  frequency: "payment_frequency",
  freq: "payment_frequency",
  last_premium_due_date: "last_premium_due_date",
  last_premium_date: "last_premium_due_date",
  last_premium_due: "last_premium_due_date",
  offsets_override: "offsets_override",
  offsets: "offsets_override",
  reminder_offsets: "offsets_override",
  reminder_days: "offsets_override",
  watchers: "watchers",
  watcher: "watchers",
  watcher_names: "watchers",
  notes: "notes",
  note: "notes",
  remarks: "notes",
};

const FREQUENCY_ALIASES: Record<string, PaymentFrequency> = {
  one_time: "one_time",
  onetime: "one_time",
  once: "one_time",
  yearly: "yearly",
  annual: "yearly",
  annually: "yearly",
  half_yearly: "half_yearly",
  halfyearly: "half_yearly",
  semi_annual: "half_yearly",
  semiannual: "half_yearly",
  quarterly: "quarterly",
  quarter: "quarterly",
  monthly: "monthly",
  month: "monthly",
};

const SLASH_DATE_RE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const LONG_DIGIT_RUN_RE = /(?:\d[ -]?){11,}\d/;

export type CsvParseResult = {
  rows: string[][];
  error: string | null;
};

export type CsvImportRowStatus = "valid" | "duplicate" | "error";

export type CsvValidatedRow = {
  /** 1-based spreadsheet row number (header is row 1). */
  rowNumber: number;
  status: CsvImportRowStatus;
  /** Default checkbox state in preview UI. */
  selectedByDefault: boolean;
  /** Safe preview values (never contains raw >4-char idLast4). */
  preview: {
    owner: string;
    category: string;
    title: string;
    idLast4: string;
    expiryDate: string;
    amount: number | null;
    paymentFrequency: PaymentFrequency | null;
  };
  errors: string[];
  warnings: string[];
  duplicateReason: string | null;
  /** Validated payload ready for bulkCreateItemsAction; null when status === "error". */
  payload: ItemFormValues | null;
};

export type CsvValidationSummary = {
  totalRows: number;
  validCount: number;
  duplicateCount: number;
  errorCount: number;
  warningCount: number;
};

export type CsvValidationResult = {
  ok: boolean;
  fileError: string | null;
  unknownHeaders: string[];
  rows: CsvValidatedRow[];
  summary: CsvValidationSummary;
};

/** Normalize a raw CSV header name for case/separator-insensitive matching. */
export function normalizeCsvHeader(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s\-/]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
}

/** Escape a single cell value according to RFC 4180. */
export function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}

/**
 * Parse RFC 4180 CSV text client-side without external dependencies.
 * Handles UTF-8 BOM, quoted fields, escaped quotes (`""`), embedded commas/newlines,
 * and CRLF/CR/LF line endings.
 */
export function parseCsv(input: string): CsvParseResult {
  const text = input.startsWith("\uFEFF") ? input.slice(1) : input;
  if (text.length === 0) {
    return { rows: [], error: null };
  }

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      if (field.length === 0) {
        inQuotes = true;
      } else {
        return {
          rows: [],
          error: `Unexpected quote character on row ${rows.length + 1}.`,
        };
      }
      continue;
    }

    if (ch === ",") {
      row.push(field);
      field = "";
      continue;
    }

    if (ch === "\r" || ch === "\n") {
      row.push(field);
      field = "";
      rows.push(row);
      row = [];
      if (ch === "\r" && text[i + 1] === "\n") {
        i += 1;
      }
      continue;
    }

    field += ch;
  }

  if (inQuotes) {
    return {
      rows: [],
      error: `Unclosed quoted value starting before row ${rows.length + 1}.`,
    };
  }

  // Push final row if there is trailing content or pending columns.
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return { rows, error: null };
}

/**
 * Normalize `DD-MM-YYYY`, `YYYY-MM-DD`, or `DD/MM/YYYY` into canonical ISO `YYYY-MM-DD`.
 * Strictly rejects ambiguous `M/D/YYYY` values and invalid calendar dates.
 */
export function normalizeCsvDate(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  const slashMatch = SLASH_DATE_RE.exec(trimmed);
  if (slashMatch) {
    const iso = `${slashMatch[3]}-${slashMatch[2]}-${slashMatch[1]}`;
    return isValidIsoDate(iso) ? iso : null;
  }

  return normalizeDateInputToIso(trimmed);
}

/** Parse a CSV payment frequency label into a canonical `PaymentFrequency` value. */
export function parseCsvPaymentFrequency(
  value: string
): PaymentFrequency | null {
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  if (!normalized) {
    return "one_time";
  }
  return FREQUENCY_ALIASES[normalized] ?? null;
}

/** Return true if text likely contains a full card, Aadhaar, or policy number (12+ digits). */
export function hasLongDigitSequence(text: string): boolean {
  return LONG_DIGIT_RUN_RE.test(text);
}

/** Mask an overly long ID reference so full numbers are never echoed back in UI errors. */
export function maskLongIdValue(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return "";
  }
  return "•".repeat(Math.min(trimmed.length, 10));
}

function makeDuplicateKey(
  ownerMemberId: string,
  title: string,
  expiryDate: string
): string {
  return `${ownerMemberId}::${title.trim().toLowerCase()}::${expiryDate}`;
}

/** Build a ready-to-download unified sample CSV template using placeholder IDs only. */
export function buildCsvTemplate(context?: {
  members?: ReadonlyArray<MemberOption>;
  categories?: ReadonlyArray<CategoryOption>;
}): string {
  const firstMember = context?.members?.[0]?.name ?? "Alex";
  const secondMember = context?.members?.[1]?.name ?? firstMember;

  const findCategory = (pattern: RegExp, fallback: string) =>
    context?.categories?.find((c) => pattern.test(c.name))?.name ?? fallback;

  const passportCategory = findCategory(/passport/i, "Passport");
  const dlCategory = findCategory(/driving|licen[cs]e/i, "Driving Licence");
  const licCategory = findCategory(/\blic\b/i, "LIC");

  const watchersExample =
    secondMember !== firstMember ? `${firstMember};${secondMember}` : "";

  const sampleRows: string[][] = [
    [...CSV_TEMPLATE_HEADERS],
    [
      firstMember,
      passportCategory,
      "",
      "1234",
      "15-04-2020",
      "14-04-2030",
      "",
      "",
      "",
      "180,90,30,7",
      watchersExample,
      "Keep renewal appointment reminder",
    ],
    [
      firstMember,
      dlCategory,
      `${firstMember} · ${dlCategory} · ••5678`,
      "5678",
      "01-06-2016",
      "31-05-2036",
      "",
      "",
      "",
      "",
      "",
      "",
    ],
    [
      firstMember,
      licCategory,
      `${firstMember} · Jeevan Anand · ••9012`,
      "9012",
      "10-08-2018",
      "10-08-2038",
      "24500",
      "yearly",
      "10-08-2033",
      "",
      watchersExample,
      "Sample LIC policy (maturity date in expiry_date)",
    ],
  ];

  return sampleRows.map((row) => row.map(escapeCsvCell).join(",")).join("\r\n");
}

/** Validate parsed CSV text against household members, categories, existing items, and domain schemas. */
export function validateCsvImport(
  csvText: string,
  context: {
    members: ReadonlyArray<MemberOption>;
    categories: ReadonlyArray<CategoryOption>;
    existingItems: ReadonlyArray<
      Pick<ItemListRecord, "ownerMemberId" | "title" | "expiryDate">
    >;
  }
): CsvValidationResult {
  const emptySummary: CsvValidationSummary = {
    totalRows: 0,
    validCount: 0,
    duplicateCount: 0,
    errorCount: 0,
    warningCount: 0,
  };

  const parsed = parseCsv(csvText);
  if (parsed.error) {
    return {
      ok: false,
      fileError: parsed.error,
      unknownHeaders: [],
      rows: [],
      summary: emptySummary,
    };
  }

  const nonEmptyEntries = parsed.rows
    .map((cells, index) => ({ rowNumber: index + 1, cells }))
    .filter(({ cells }) => cells.some((cell) => cell.trim() !== ""));

  if (nonEmptyEntries.length === 0) {
    return {
      ok: false,
      fileError: "The CSV file is empty.",
      unknownHeaders: [],
      rows: [],
      summary: emptySummary,
    };
  }

  const headerEntry = nonEmptyEntries[0];
  const columnMap = new Map<CanonicalHeader, number>();
  const unknownHeaders: string[] = [];

  headerEntry.cells.forEach((rawHeader, index) => {
    const normalized = normalizeCsvHeader(rawHeader);
    if (!normalized) {
      return;
    }
    const canonical = HEADER_ALIASES[normalized];
    if (!canonical) {
      unknownHeaders.push(rawHeader.trim());
      return;
    }
    if (!columnMap.has(canonical)) {
      columnMap.set(canonical, index);
    }
  });

  const missingHeaders: string[] = [];
  if (!columnMap.has("owner")) missingHeaders.push("owner");
  if (!columnMap.has("expiry_date")) missingHeaders.push("expiry_date");
  if (missingHeaders.length > 0) {
    return {
      ok: false,
      fileError: `Missing required header column${missingHeaders.length === 1 ? "" : "s"}: ${missingHeaders.join(", ")}. Download the sample template to see expected columns.`,
      unknownHeaders,
      rows: [],
      summary: emptySummary,
    };
  }

  const dataEntries = nonEmptyEntries.slice(1);
  if (dataEntries.length === 0) {
    return {
      ok: false,
      fileError: "The CSV has headers but no item rows to import.",
      unknownHeaders,
      rows: [],
      summary: emptySummary,
    };
  }

  if (dataEntries.length > CSV_MAX_ROWS) {
    return {
      ok: false,
      fileError: `Too many rows (${dataEntries.length}). Maximum allowed per import is ${CSV_MAX_ROWS} rows.`,
      unknownHeaders,
      rows: [],
      summary: emptySummary,
    };
  }

  const memberByLowerName = new Map(
    context.members.map((m) => [m.name.trim().toLowerCase(), m])
  );
  const categoryByLowerName = new Map(
    context.categories.map((c) => [c.name.trim().toLowerCase(), c])
  );

  const existingKeys = new Set(
    context.existingItems.map((item) =>
      makeDuplicateKey(item.ownerMemberId, item.title, item.expiryDate)
    )
  );
  const seenInCsv = new Map<string, number>();

  const rows: CsvValidatedRow[] = [];
  let validCount = 0;
  let duplicateCount = 0;
  let errorCount = 0;
  let warningCount = 0;

  for (const { rowNumber, cells } of dataEntries) {
    const getCell = (header: CanonicalHeader): string => {
      const idx = columnMap.get(header);
      if (idx === undefined) return "";
      return (cells[idx] ?? "").trim();
    };

    const rawOwner = getCell("owner");
    const rawCategory = getCell("category");
    const rawTitle = getCell("title");
    const rawIdLast4 = getCell("id_last4");
    const rawIssueDate = getCell("issue_date");
    const rawExpiryDate = getCell("expiry_date");
    const rawAmount = getCell("amount");
    const rawFrequency = getCell("payment_frequency");
    const rawLastPremiumDue = getCell("last_premium_due_date");
    const rawOffsets = getCell("offsets_override");
    const rawWatchers = getCell("watchers");
    const rawNotes = getCell("notes");

    const errors: string[] = [];
    const warnings: string[] = [];

    // Owner lookup (strict, case-insensitive)
    const owner = rawOwner
      ? memberByLowerName.get(rawOwner.toLowerCase())
      : undefined;
    if (!rawOwner) {
      errors.push("Owner is required.");
    } else if (!owner) {
      errors.push(`Unknown owner "${rawOwner}".`);
    }

    // Category lookup (optional; strict if provided)
    const category = rawCategory
      ? categoryByLowerName.get(rawCategory.toLowerCase())
      : undefined;
    if (rawCategory && !category) {
      errors.push(`Unknown category "${rawCategory}".`);
    }

    // id_last4 privacy & format check (never auto-trim >4 chars, never echo raw value)
    let idLast4: string | null = null;
    let previewIdLast4 = "";
    if (rawIdLast4) {
      if (rawIdLast4.length > 4) {
        previewIdLast4 = maskLongIdValue(rawIdLast4);
        errors.push(
          `id_last4 must be 1–4 characters only (${previewIdLast4}). Never upload full ID numbers.`
        );
      } else if (!ID_LAST4_REGEX.test(rawIdLast4)) {
        previewIdLast4 = rawIdLast4;
        errors.push("id_last4 must contain only 1–4 alphanumeric characters.");
      } else {
        idLast4 = rawIdLast4.toUpperCase();
        previewIdLast4 = idLast4;
      }
    }

    // Title: use verbatim if given, else auto-build `<Owner> · <Category> · ••<Last4>`
    let resolvedTitle = rawTitle;
    if (!resolvedTitle) {
      if (owner && category) {
        resolvedTitle = buildItemTitle({
          ownerName: owner.name,
          typeLabel: category.name,
          idLast4,
        });
      } else if (!rawTitle && !rawCategory) {
        errors.push("Title is required when category is blank.");
      }
    }

    // Dates (accept DD-MM-YYYY, YYYY-MM-DD, DD/MM/YYYY)
    let normalizedIssueDate: string | null = null;
    if (rawIssueDate) {
      const iso = normalizeCsvDate(rawIssueDate);
      if (!iso) {
        errors.push(
          `Invalid issue_date "${rawIssueDate}". Use DD-MM-YYYY, DD/MM/YYYY, or YYYY-MM-DD.`
        );
      } else {
        normalizedIssueDate = iso;
      }
    }

    let normalizedExpiryDate = "";
    if (!rawExpiryDate) {
      errors.push("Expiry date is required.");
    } else {
      const iso = normalizeCsvDate(rawExpiryDate);
      if (!iso) {
        errors.push(
          `Invalid expiry_date "${rawExpiryDate}". Use DD-MM-YYYY, DD/MM/YYYY, or YYYY-MM-DD.`
        );
      } else {
        normalizedExpiryDate = iso;
      }
    }

    // LIC-specific fields
    const isLic = isLicCategoryName(category?.name);
    let amountInput: string | null = null;
    let frequencyInput: PaymentFrequency = "one_time";
    let lastPremiumDueInput: string | null = null;

    const hasNonDefaultFrequency =
      rawFrequency !== "" &&
      rawFrequency.toLowerCase().replace(/[\s-]+/g, "_") !== "one_time" &&
      rawFrequency.toLowerCase() !== "once";
    const hasLicValues =
      Boolean(rawAmount) ||
      hasNonDefaultFrequency ||
      Boolean(rawLastPremiumDue);

    if ((!rawCategory || category) && !isLic && hasLicValues) {
      warnings.push("LIC-only fields ignored for non-LIC category.");
    } else if (isLic) {
      if (rawAmount) {
        amountInput = rawAmount;
      }
      if (rawFrequency) {
        const parsedFrequency = parseCsvPaymentFrequency(rawFrequency);
        if (!parsedFrequency) {
          errors.push(
            `Invalid payment_frequency "${rawFrequency}". Use one_time, yearly, half_yearly, quarterly, or monthly.`
          );
        } else {
          frequencyInput = parsedFrequency;
        }
      }
      if (rawLastPremiumDue) {
        const iso = normalizeCsvDate(rawLastPremiumDue);
        if (!iso) {
          errors.push(
            `Invalid last_premium_due_date "${rawLastPremiumDue}". Use DD-MM-YYYY, DD/MM/YYYY, or YYYY-MM-DD.`
          );
        } else {
          lastPremiumDueInput = iso;
        }
      }
    }

    // Watchers (semicolon- or comma-separated member names)
    const watcherMemberIds: string[] = [];
    if (rawWatchers) {
      const parts = rawWatchers
        .split(/[;,]/)
        .map((part) => part.trim())
        .filter(Boolean);
      const unknownWatchers: string[] = [];
      for (const name of parts) {
        const match = memberByLowerName.get(name.toLowerCase());
        if (!match) {
          unknownWatchers.push(name);
        } else if (!watcherMemberIds.includes(match.id)) {
          watcherMemberIds.push(match.id);
        }
      }
      if (unknownWatchers.length > 0) {
        errors.push(`Unknown watcher(s): ${unknownWatchers.join(", ")}.`);
      }
    }

    // Notes privacy warning (non-blocking)
    if (rawNotes && hasLongDigitSequence(rawNotes)) {
      warnings.push(
        "Notes appear to contain a long number (12+ digits). Avoid storing full ID or card numbers."
      );
    }

    // Build payload candidate and validate with the shared itemFormSchema
    let payload: ItemFormValues | null = null;
    if (errors.length === 0 && owner) {
      const candidate: ItemFormValues = {
        title: resolvedTitle,
        ownerMemberId: owner.id,
        categoryId: category?.id ?? "",
        idLast4: idLast4 ?? "",
        issueDate: normalizedIssueDate ?? "",
        lastPremiumDueDate: lastPremiumDueInput ?? "",
        expiryDate: normalizedExpiryDate,
        amount: amountInput ?? "",
        paymentFrequency: frequencyInput,
        offsetsOverride: rawOffsets,
        notes: rawNotes,
        watcherMemberIds,
      };

      const schemaResult = itemFormSchema.safeParse(candidate);
      if (!schemaResult.success) {
        for (const issue of schemaResult.error.issues) {
          if (!errors.includes(issue.message)) {
            errors.push(issue.message);
          }
        }
      } else {
        payload = {
          title: schemaResult.data.title,
          ownerMemberId: schemaResult.data.ownerMemberId,
          categoryId: schemaResult.data.categoryId ?? "",
          idLast4: schemaResult.data.idLast4 ?? "",
          issueDate: schemaResult.data.issueDate ?? "",
          lastPremiumDueDate: schemaResult.data.lastPremiumDueDate ?? "",
          expiryDate: schemaResult.data.expiryDate,
          amount:
            schemaResult.data.amount !== null
              ? String(schemaResult.data.amount)
              : "",
          paymentFrequency: schemaResult.data.paymentFrequency,
          offsetsOverride: schemaResult.data.offsetsOverride
            ? schemaResult.data.offsetsOverride.join(", ")
            : "",
          notes: schemaResult.data.notes ?? "",
          watcherMemberIds: schemaResult.data.watcherMemberIds,
        };
      }
    }

    const previewAmount = (() => {
      if (!payload || !payload.amount) return null;
      const num = Number(payload.amount);
      return Number.isFinite(num) ? num : null;
    })();

    if (errors.length > 0 || !payload) {
      errorCount += 1;
      if (warnings.length > 0) warningCount += 1;
      rows.push({
        rowNumber,
        status: "error",
        selectedByDefault: false,
        preview: {
          owner: owner?.name ?? rawOwner,
          category: category?.name ?? rawCategory,
          title: resolvedTitle || "(Missing title)",
          idLast4: previewIdLast4,
          expiryDate: normalizedExpiryDate || rawExpiryDate,
          amount: previewAmount,
          paymentFrequency: isLic ? frequencyInput : null,
        },
        errors,
        warnings,
        duplicateReason: null,
        payload: null,
      });
      continue;
    }

    // Duplicate detection (against existing items and earlier valid rows in CSV)
    const dedupeKey = makeDuplicateKey(
      payload.ownerMemberId,
      payload.title,
      payload.expiryDate
    );
    let duplicateReason: string | null = null;
    if (existingKeys.has(dedupeKey)) {
      duplicateReason = "Matches an existing item (same owner, title, expiry).";
    } else if (seenInCsv.has(dedupeKey)) {
      duplicateReason = `Duplicate of row ${seenInCsv.get(dedupeKey)} in this CSV.`;
    } else {
      seenInCsv.set(dedupeKey, rowNumber);
    }

    if (warnings.length > 0) warningCount += 1;

    if (duplicateReason) {
      duplicateCount += 1;
      rows.push({
        rowNumber,
        status: "duplicate",
        selectedByDefault: false,
        preview: {
          owner: owner?.name ?? rawOwner,
          category: category?.name ?? "",
          title: payload.title,
          idLast4: previewIdLast4,
          expiryDate: payload.expiryDate,
          amount: previewAmount,
          paymentFrequency: isLic ? frequencyInput : null,
        },
        errors: [],
        warnings,
        duplicateReason,
        payload,
      });
    } else {
      validCount += 1;
      rows.push({
        rowNumber,
        status: "valid",
        selectedByDefault: true,
        preview: {
          owner: owner?.name ?? rawOwner,
          category: category?.name ?? "",
          title: payload.title,
          idLast4: previewIdLast4,
          expiryDate: payload.expiryDate,
          amount: previewAmount,
          paymentFrequency: isLic ? frequencyInput : null,
        },
        errors: [],
        warnings,
        duplicateReason: null,
        payload,
      });
    }
  }

  return {
    ok: true,
    fileError: null,
    unknownHeaders,
    rows,
    summary: {
      totalRows: rows.length,
      validCount,
      duplicateCount,
      errorCount,
      warningCount,
    },
  };
}
