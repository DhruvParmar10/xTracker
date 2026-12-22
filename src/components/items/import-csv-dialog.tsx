"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  DownloadIcon,
  FileSpreadsheetIcon,
  ShieldAlertIcon,
  UploadIcon,
  XCircleIcon,
} from "lucide-react";
import { bulkCreateItemsAction } from "@/app/(app)/items/actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDisplayDate } from "@/lib/dates";
import {
  buildCsvTemplate,
  CSV_MAX_FILE_BYTES,
  CSV_MAX_ROWS,
  validateCsvImport,
  type CsvValidatedRow,
  type CsvValidationResult,
} from "@/lib/items/csv-import";
import { formatInr, getFrequencyShortLabel } from "@/lib/items/financial-year";
import type {
  CategoryOption,
  ItemListRecord,
  MemberOption,
} from "@/lib/items/queries";
import { cn } from "cn";

type ImportCsvDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  members: MemberOption[];
  categories: CategoryOption[];
  existingItems: ItemListRecord[];
  onSuccess: (message: string) => void;
};

type Step = "upload" | "preview" | "confirm";
type RowFilter = "all" | "valid" | "duplicate" | "error";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.round(bytes / 102.4) / 10} KB`;
}

export function ImportCsvDialog({
  open,
  onOpenChange,
  members,
  categories,
  existingItems,
  onSuccess,
}: ImportCsvDialogProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>("upload");
  const [isDragging, setIsDragging] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [validation, setValidation] = useState<CsvValidationResult | null>(
    null
  );
  const [selectedRows, setSelectedRows] = useState<Set<number>>(
    () => new Set()
  );
  const [rowFilter, setRowFilter] = useState<RowFilter>("all");
  const [isPending, startTransition] = useTransition();

  function resetState() {
    setStep("upload");
    setIsDragging(false);
    setFileName(null);
    setFileError(null);
    setSubmitError(null);
    setValidation(null);
    setSelectedRows(new Set());
    setRowFilter("all");
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && isPending) {
      return;
    }
    if (!nextOpen) {
      resetState();
    }
    onOpenChange(nextOpen);
  }

  function handleDownloadTemplate() {
    const csv = buildCsvTemplate({ members, categories });
    const blob = new Blob(["\uFEFF", csv], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "x-tracker-import-template.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  async function processFile(file: File) {
    setFileError(null);
    setSubmitError(null);

    const lowerName = file.name.toLowerCase();
    const isCsv =
      lowerName.endsWith(".csv") ||
      file.type === "text/csv" ||
      file.type === "application/vnd.ms-excel";
    if (!isCsv) {
      setFileError("Please choose a .csv file.");
      return;
    }

    if (file.size === 0) {
      setFileError("The selected file is empty.");
      return;
    }

    if (file.size > CSV_MAX_FILE_BYTES) {
      setFileError(
        `File is too large (${formatFileSize(file.size)}). Maximum allowed size is 1 MB.`
      );
      return;
    }

    let text: string;
    try {
      text = await file.text();
    } catch {
      setFileError("Could not read the selected file. Please try again.");
      return;
    }

    const result = validateCsvImport(text, {
      members,
      categories,
      existingItems,
    });

    if (!result.ok || result.fileError) {
      setValidation(null);
      setFileError(result.fileError ?? "Could not parse the CSV file.");
      return;
    }

    const initialSelected = new Set<number>();
    for (const row of result.rows) {
      if (row.selectedByDefault && row.payload) {
        initialSelected.add(row.rowNumber);
      }
    }

    setFileName(file.name);
    setValidation(result);
    setSelectedRows(initialSelected);
    setRowFilter("all");
    setStep("preview");
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) {
      void processFile(file);
    }
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  }

  const importableRows = useMemo(
    () =>
      validation?.rows.filter((row) => row.status !== "error" && row.payload) ??
      [],
    [validation]
  );

  const filteredRows = useMemo(() => {
    if (!validation) return [];
    if (rowFilter === "all") return validation.rows;
    return validation.rows.filter((row) => row.status === rowFilter);
  }, [validation, rowFilter]);

  const selectedPayloads = useMemo(() => {
    if (!validation) return [];
    return validation.rows
      .filter((row) => selectedRows.has(row.rowNumber) && row.payload !== null)
      .map((row) => row.payload!);
  }, [validation, selectedRows]);

  const selectedDuplicateCount = useMemo(() => {
    if (!validation) return 0;
    return validation.rows.filter(
      (row) => row.status === "duplicate" && selectedRows.has(row.rowNumber)
    ).length;
  }, [validation, selectedRows]);

  const allImportableSelected =
    importableRows.length > 0 &&
    importableRows.every((row) => selectedRows.has(row.rowNumber));

  function toggleRow(row: CsvValidatedRow, checked: boolean) {
    if (row.status === "error" || !row.payload) return;
    setSelectedRows((prev) => {
      const next = new Set(prev);
      if (checked) {
        next.add(row.rowNumber);
      } else {
        next.delete(row.rowNumber);
      }
      return next;
    });
  }

  function toggleAllImportable() {
    if (allImportableSelected) {
      setSelectedRows(new Set());
      return;
    }
    setSelectedRows(new Set(importableRows.map((row) => row.rowNumber)));
  }

  function handleConfirmImport() {
    if (selectedPayloads.length === 0) return;
    setSubmitError(null);
    startTransition(async () => {
      const result = await bulkCreateItemsAction(selectedPayloads);
      if (!result.ok) {
        setSubmitError(result.error);
        return;
      }
      onSuccess(result.message);
      resetState();
      onOpenChange(false);
    });
  }

  const summary = validation?.summary;
  const skippedErrorCount = summary?.errorCount ?? 0;
  const skippedUncheckedCount = Math.max(
    0,
    importableRows.length - selectedPayloads.length
  );

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className={cn(
          "flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0",
          step === "preview" ? "sm:max-w-4xl" : "sm:max-w-xl"
        )}
      >
        <DialogHeader className="border-b border-slate-200/80 px-5 pt-5 pb-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle className="flex items-center gap-2">
              <FileSpreadsheetIcon className="size-5 text-primary" />
              Import items from CSV
            </DialogTitle>
            <Badge
              variant="secondary"
              className="rounded-full text-[11px] font-medium"
            >
              {step === "upload"
                ? "Step 1 of 3 · Upload"
                : step === "preview"
                  ? "Step 2 of 3 · Preview"
                  : "Step 3 of 3 · Confirm"}
            </Badge>
          </div>
          <DialogDescription>
            {step === "upload"
              ? "Bulk-add household items using a single CSV file. Files are parsed in your browser before anything is saved."
              : step === "preview"
                ? `Review ${fileName ?? "your CSV"} and choose which rows to import. Duplicates are unchecked by default.`
                : "Confirm the items to save. All selected items are added together in one transaction."}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">
          {step === "upload" ? (
            <div className="space-y-4">
              <Alert className="border-sky-200 bg-sky-50/70 text-sky-900">
                <ShieldAlertIcon className="size-4 text-sky-700" />
                <AlertDescription className="text-xs leading-relaxed text-sky-900">
                  <strong>Privacy rule:</strong> Never include full passport,
                  Aadhaar, DL, policy, or card numbers. Only put the last 1–4
                  characters in{" "}
                  <code className="rounded bg-sky-100 px-1 py-0.5 font-mono text-[11px]">
                    id_last4
                  </code>
                  . Rows with longer IDs are rejected locally before upload.
                </AlertDescription>
              </Alert>

              {fileError ? (
                <Alert variant="destructive">
                  <XCircleIcon className="size-4" />
                  <AlertDescription>{fileError}</AlertDescription>
                </Alert>
              ) : null}

              <div
                onDragOver={(event) => {
                  event.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={cn(
                  "flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-8 text-center transition",
                  isDragging
                    ? "border-primary bg-primary/5"
                    : "border-slate-300 bg-slate-50/70 hover:border-slate-400"
                )}
              >
                <div className="mb-3 flex size-11 items-center justify-center rounded-full bg-white text-primary shadow-xs ring-1 ring-slate-200/80">
                  <UploadIcon className="size-5" />
                </div>
                <p className="text-sm font-medium text-slate-900">
                  Drop your CSV file here, or browse
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Max {CSV_MAX_ROWS} rows · Max 1 MB · UTF-8{" "}
                  <span className="font-mono">.csv</span>
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileChange}
                  className="hidden"
                  aria-label="Choose CSV file"
                />
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <Button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-full px-4"
                  >
                    <UploadIcon />
                    Choose CSV file
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleDownloadTemplate}
                    className="rounded-full bg-white px-4"
                  >
                    <DownloadIcon />
                    Download sample template
                  </Button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 text-xs text-slate-600">
                <p className="font-semibold text-slate-800">
                  Expected columns (case-insensitive)
                </p>
                <p className="mt-1.5 leading-relaxed">
                  <span className="font-medium text-slate-900">Required:</span>{" "}
                  <code className="font-mono text-[11px]">owner</code>,{" "}
                  <code className="font-mono text-[11px]">expiry_date</code>
                </p>
                <p className="mt-1 leading-relaxed">
                  <span className="font-medium text-slate-900">Optional:</span>{" "}
                  <code className="font-mono text-[11px]">category</code>,{" "}
                  <code className="font-mono text-[11px]">title</code>,{" "}
                  <code className="font-mono text-[11px]">id_last4</code>,{" "}
                  <code className="font-mono text-[11px]">issue_date</code>,{" "}
                  <code className="font-mono text-[11px]">amount</code>,{" "}
                  <code className="font-mono text-[11px]">
                    payment_frequency
                  </code>
                  ,{" "}
                  <code className="font-mono text-[11px]">
                    last_premium_due_date
                  </code>
                  ,{" "}
                  <code className="font-mono text-[11px]">
                    offsets_override
                  </code>
                  , <code className="font-mono text-[11px]">watchers</code>,{" "}
                  <code className="font-mono text-[11px]">notes</code>
                </p>
                <p className="mt-1.5 text-slate-500">
                  Dates accept <code className="font-mono">DD-MM-YYYY</code>,{" "}
                  <code className="font-mono">DD/MM/YYYY</code>, or{" "}
                  <code className="font-mono">YYYY-MM-DD</code>. Leave{" "}
                  <code className="font-mono">title</code> blank to auto-format
                  as <span className="italic">Owner · Category · ••Last4</span>.
                  LIC fields apply only to LIC items.
                </p>
              </div>
            </div>
          ) : null}

          {step === "preview" && validation && summary ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={rowFilter === "all" ? "default" : "outline"}
                    onClick={() => setRowFilter("all")}
                    className="h-8 rounded-full px-3 text-xs"
                  >
                    All ({summary.totalRows})
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={rowFilter === "valid" ? "default" : "outline"}
                    disabled={summary.validCount === 0}
                    onClick={() => setRowFilter("valid")}
                    className="h-8 rounded-full px-3 text-xs"
                  >
                    Ready ({summary.validCount})
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={rowFilter === "duplicate" ? "default" : "outline"}
                    disabled={summary.duplicateCount === 0}
                    onClick={() => setRowFilter("duplicate")}
                    className="h-8 rounded-full px-3 text-xs"
                  >
                    Duplicates ({summary.duplicateCount})
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={rowFilter === "error" ? "default" : "outline"}
                    disabled={summary.errorCount === 0}
                    onClick={() => setRowFilter("error")}
                    className="h-8 rounded-full px-3 text-xs"
                  >
                    Errors ({summary.errorCount})
                  </Button>
                </div>
                <span className="text-xs font-medium text-slate-600">
                  {selectedPayloads.length} selected for import
                </span>
              </div>

              {validation.unknownHeaders.length > 0 ? (
                <Alert className="border-amber-200 bg-amber-50/70 text-amber-900">
                  <AlertTriangleIcon className="size-4 text-amber-700" />
                  <AlertDescription className="text-xs text-amber-900">
                    Ignored unrecognized column
                    {validation.unknownHeaders.length === 1 ? "" : "s"}:{" "}
                    <span className="font-mono">
                      {validation.unknownHeaders.join(", ")}
                    </span>
                  </AlertDescription>
                </Alert>
              ) : null}

              <div className="overflow-x-auto rounded-xl border border-slate-200/80 bg-white">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                      <TableHead className="w-10">
                        <Checkbox
                          checked={allImportableSelected}
                          disabled={importableRows.length === 0}
                          onCheckedChange={toggleAllImportable}
                          aria-label="Select all valid rows"
                        />
                      </TableHead>
                      <TableHead className="w-12 text-xs">Row</TableHead>
                      <TableHead className="w-24 text-xs">Status</TableHead>
                      <TableHead className="min-w-[180px] text-xs">
                        Item
                      </TableHead>
                      <TableHead className="min-w-[120px] text-xs">
                        Owner / Category
                      </TableHead>
                      <TableHead className="min-w-[100px] text-xs">
                        Expiry
                      </TableHead>
                      <TableHead className="min-w-[200px] text-xs">
                        Details / Issues
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredRows.map((row) => {
                      const isChecked = selectedRows.has(row.rowNumber);
                      const hasIdSuffixInTitle =
                        Boolean(row.preview.idLast4) &&
                        row.preview.title
                          .toUpperCase()
                          .includes(`••${row.preview.idLast4.toUpperCase()}`);
                      const showSeparateLast4 =
                        Boolean(row.preview.idLast4) &&
                        !hasIdSuffixInTitle &&
                        row.status !== "error";

                      return (
                        <TableRow
                          key={row.rowNumber}
                          className={cn(
                            row.status === "error" && "bg-red-50/40",
                            row.status === "duplicate" &&
                              !isChecked &&
                              "bg-amber-50/30"
                          )}
                        >
                          <TableCell className="align-top">
                            <Checkbox
                              checked={isChecked}
                              disabled={row.status === "error"}
                              onCheckedChange={(checked) =>
                                toggleRow(row, Boolean(checked))
                              }
                              aria-label={`Select row ${row.rowNumber}`}
                            />
                          </TableCell>
                          <TableCell className="align-top font-mono text-xs text-slate-500">
                            {row.rowNumber}
                          </TableCell>
                          <TableCell className="align-top">
                            {row.status === "valid" ? (
                              <Badge className="gap-1 rounded-full bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
                                <CheckCircle2Icon className="size-3" />
                                Valid
                              </Badge>
                            ) : row.status === "duplicate" ? (
                              <Badge className="gap-1 rounded-full bg-amber-100 text-amber-800 hover:bg-amber-100">
                                <AlertTriangleIcon className="size-3" />
                                Duplicate
                              </Badge>
                            ) : (
                              <Badge className="gap-1 rounded-full bg-red-100 text-red-800 hover:bg-red-100">
                                <XCircleIcon className="size-3" />
                                Error
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="align-top">
                            <div className="space-y-0.5">
                              <p className="text-xs font-medium text-slate-900">
                                {row.preview.title}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {showSeparateLast4 ? (
                                  <span className="font-mono text-[11px] text-slate-500">
                                    ••{row.preview.idLast4}
                                  </span>
                                ) : null}
                                {row.preview.amount !== null ? (
                                  <span className="text-[11px] font-medium text-slate-600">
                                    {formatInr(row.preview.amount)}
                                    {row.preview.paymentFrequency &&
                                    row.preview.paymentFrequency !== "one_time"
                                      ? ` / ${getFrequencyShortLabel(row.preview.paymentFrequency)}`
                                      : ""}
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="align-top text-xs">
                            <p className="font-medium text-slate-800">
                              {row.preview.owner || "—"}
                            </p>
                            <p className="text-slate-500">
                              {row.preview.category || "Uncategorized"}
                            </p>
                          </TableCell>
                          <TableCell className="align-top font-mono text-xs whitespace-nowrap text-slate-700">
                            {formatDisplayDate(row.preview.expiryDate) || "—"}
                          </TableCell>
                          <TableCell className="align-top text-xs">
                            <div className="space-y-1">
                              {row.errors.map((err, idx) => (
                                <p key={`err-${idx}`} className="text-red-700">
                                  {err}
                                </p>
                              ))}
                              {row.duplicateReason ? (
                                <p className="text-amber-800">
                                  {row.duplicateReason}
                                </p>
                              ) : null}
                              {row.warnings.map((warn, idx) => (
                                <p
                                  key={`warn-${idx}`}
                                  className="text-amber-700"
                                >
                                  Note: {warn}
                                </p>
                              ))}
                              {row.errors.length === 0 &&
                              !row.duplicateReason &&
                              row.warnings.length === 0 ? (
                                <span className="text-slate-400">
                                  Ready to import
                                </span>
                              ) : null}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </div>
          ) : null}

          {step === "confirm" ? (
            <div className="space-y-4">
              {submitError ? (
                <Alert variant="destructive">
                  <XCircleIcon className="size-4" />
                  <AlertDescription>{submitError}</AlertDescription>
                </Alert>
              ) : null}

              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-xl bg-white p-3 shadow-xs ring-1 ring-slate-200/70">
                    <p className="text-2xl font-bold text-emerald-700">
                      {selectedPayloads.length}
                    </p>
                    <p className="text-xs text-slate-600">To import</p>
                  </div>
                  <div className="rounded-xl bg-white p-3 shadow-xs ring-1 ring-slate-200/70">
                    <p className="text-2xl font-bold text-amber-700">
                      {skippedUncheckedCount}
                    </p>
                    <p className="text-xs text-slate-600">Skipped</p>
                  </div>
                  <div className="rounded-xl bg-white p-3 shadow-xs ring-1 ring-slate-200/70">
                    <p className="text-2xl font-bold text-red-700">
                      {skippedErrorCount}
                    </p>
                    <p className="text-xs text-slate-600">Errors</p>
                  </div>
                </div>
              </div>

              {selectedDuplicateCount > 0 ? (
                <Alert className="border-amber-200 bg-amber-50/70 text-amber-900">
                  <AlertTriangleIcon className="size-4 text-amber-700" />
                  <AlertDescription className="text-xs text-amber-900">
                    You opted to include{" "}
                    <strong>{selectedDuplicateCount}</strong> flagged duplicate
                    {selectedDuplicateCount === 1 ? "" : "s"}. They will be
                    created as new items.
                  </AlertDescription>
                </Alert>
              ) : null}

              <p className="text-xs leading-relaxed text-slate-600">
                All {selectedPayloads.length} item
                {selectedPayloads.length === 1 ? "" : "s"} will be validated
                again on the server and inserted in a single database
                transaction. Existing items will not be modified.
              </p>
            </div>
          ) : null}
        </div>

        <DialogFooter className="border-t border-slate-200/80 bg-slate-50/60 px-5 py-3.5 sm:px-6">
          {step === "upload" ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
            >
              Cancel
            </Button>
          ) : null}

          {step === "preview" ? (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setStep("upload");
                  setSubmitError(null);
                }}
              >
                Choose another file
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleOpenChange(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={selectedPayloads.length === 0}
                  onClick={() => {
                    setSubmitError(null);
                    setStep("confirm");
                  }}
                >
                  Continue ({selectedPayloads.length})
                </Button>
              </div>
            </div>
          ) : null}

          {step === "confirm" ? (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() => {
                  setSubmitError(null);
                  setStep("preview");
                }}
              >
                Back to preview
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isPending}
                  onClick={() => handleOpenChange(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={isPending || selectedPayloads.length === 0}
                  onClick={handleConfirmImport}
                >
                  {isPending
                    ? "Importing…"
                    : `Import ${selectedPayloads.length} item${selectedPayloads.length === 1 ? "" : "s"}`}
                </Button>
              </div>
            </div>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
