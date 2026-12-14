"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  CameraIcon,
  ImageUpIcon,
  LoaderCircleIcon,
  ScanTextIcon,
  Trash2Icon,
} from "lucide-react";
import { CameraViewfinder } from "@/components/items/camera-viewfinder";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { CategoryOption, MemberOption } from "@/lib/items/queries";
import {
  OCR_DOCUMENT_TYPE_OPTIONS,
  OCR_PARSERS,
  parseOcrText,
  type OcrDocumentType,
  type OcrExtractedFields,
} from "@/lib/ocr";
import { runClientOcr, type OcrProgress } from "@/lib/ocr/client";

type ScanDocumentDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  members: MemberOption[];
  categories: CategoryOption[];
  defaultOwnerMemberId: string;
  onExtracted: (result: OcrExtractedFields) => void;
};

type SelectedImage = {
  file: File;
  previewUrl: string;
};

function ImageSlot({
  title,
  subtitle,
  image,
  disabled,
  onOpenCamera,
  onPick,
  onClear,
}: {
  title: string;
  subtitle: string;
  image: SelectedImage | null;
  disabled: boolean;
  onOpenCamera: (fallbackPicker: () => void) => void;
  onPick: (file: File) => void;
  onClear: () => void;
}) {
  const cameraInputId = useId();
  const uploadInputId = useId();
  const cameraRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) {
      onPick(file);
    }
  }

  return (
    <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5">
      <div className="mb-2.5 flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-slate-900">{title}</p>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
        {image ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={onClear}
            className="h-7 px-2 text-xs text-slate-600 hover:text-destructive"
          >
            <Trash2Icon className="size-3.5" />
            Remove
          </Button>
        ) : null}
      </div>

      <input
        id={cameraInputId}
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
        disabled={disabled}
      />
      <input
        id={uploadInputId}
        ref={uploadRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
        disabled={disabled}
      />

      {image ? (
        <div className="space-y-2.5">
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={image.previewUrl}
              alt={title}
              className="max-h-44 w-full object-contain"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => onOpenCamera(() => cameraRef.current?.click())}
              className="rounded-lg bg-white text-xs"
            >
              <CameraIcon className="size-3.5" />
              Retake photo
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => uploadRef.current?.click()}
              className="rounded-lg bg-white text-xs"
            >
              <ImageUpIcon className="size-3.5" />
              Replace image
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          <Button
            type="button"
            variant="outline"
            disabled={disabled}
            onClick={() => onOpenCamera(() => cameraRef.current?.click())}
            className="h-10 justify-center rounded-xl border-slate-200 bg-white text-slate-800 hover:bg-slate-100"
          >
            <CameraIcon className="size-4" />
            Take photo
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={disabled}
            onClick={() => uploadRef.current?.click()}
            className="h-10 justify-center rounded-xl border-slate-200 bg-white text-slate-800 hover:bg-slate-100"
          >
            <ImageUpIcon className="size-4" />
            Upload image
          </Button>
        </div>
      )}
    </div>
  );
}

export function ScanDocumentDialog({
  open,
  onOpenChange,
  members,
  categories,
  defaultOwnerMemberId,
  onExtracted,
}: ScanDocumentDialogProps) {
  const [documentType, setDocumentType] =
    useState<OcrDocumentType>("driving_licence");
  const [frontImage, setFrontImage] = useState<SelectedImage | null>(null);
  const [backImage, setBackImage] = useState<SelectedImage | null>(null);
  const [showBackSlot, setShowBackSlot] = useState(false);
  const [activeCameraSide, setActiveCameraSide] = useState<
    "front" | "back" | null
  >(null);
  const [isScanning, setIsScanning] = useState(false);
  const [progress, setProgress] = useState<OcrProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fallbackPickerRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const url = frontImage?.previewUrl;
    return () => {
      if (url) {
        URL.revokeObjectURL(url);
      }
    };
  }, [frontImage]);

  useEffect(() => {
    const url = backImage?.previewUrl;
    return () => {
      if (url) {
        URL.revokeObjectURL(url);
      }
    };
  }, [backImage]);

  function clearImages() {
    setFrontImage(null);
    setBackImage(null);
    setShowBackSlot(false);
    setActiveCameraSide(null);
  }

  function handleOpenCamera(
    side: "front" | "back",
    fallbackPicker: () => void
  ) {
    setError(null);
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.mediaDevices?.getUserMedia === "function"
    ) {
      fallbackPickerRef.current = fallbackPicker;
      setActiveCameraSide(side);
      return;
    }
    fallbackPicker();
  }

  function handleOpenChange(nextOpen: boolean) {
    if (isScanning && !nextOpen) {
      return;
    }
    if (!nextOpen) {
      clearImages();
      setProgress(null);
      setError(null);
    }
    onOpenChange(nextOpen);
  }

  function setSlotImage(side: "front" | "back", file: File) {
    setError(null);
    const previewUrl = URL.createObjectURL(file);
    if (side === "front") {
      setFrontImage({ file, previewUrl });
    } else {
      setBackImage({ file, previewUrl });
    }
  }

  function clearSlotImage(side: "front" | "back") {
    if (side === "front") {
      setFrontImage(null);
    } else {
      setBackImage(null);
    }
  }

  async function handleScan() {
    if (!frontImage) {
      setError("Please take or upload a photo of the document first.");
      return;
    }

    setError(null);
    setIsScanning(true);
    setProgress({
      stage: "Starting OCR…",
      progress: 5,
      imageIndex: 0,
      imageCount: backImage ? 2 : 1,
    });

    try {
      const files = backImage
        ? [frontImage.file, backImage.file]
        : [frontImage.file];
      const ocrResult = await runClientOcr(files, setProgress);
      const extracted = parseOcrText(documentType, ocrResult.text, {
        members,
        categories,
        defaultOwnerMemberId,
        confidence: ocrResult.confidence,
      });

      clearImages();
      setProgress(null);
      onOpenChange(false);
      onExtracted(extracted);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Failed to read document text. Check your connection or try a clearer photo.";
      setError(message);
    } finally {
      setIsScanning(false);
    }
  }

  const activeParser = OCR_PARSERS[documentType];

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ScanTextIcon className="size-5 text-primary" />
            Scan document
          </DialogTitle>
          <DialogDescription>
            Runs locally in your browser to pre-fill item details. Images stay
            on your device and are never uploaded or saved.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="ocr-document-type">Document type</Label>
            <Select
              value={documentType}
              disabled={isScanning || activeCameraSide !== null}
              onValueChange={(val) => {
                if (val && val in OCR_PARSERS) {
                  setDocumentType(val as OcrDocumentType);
                }
              }}
            >
              <SelectTrigger id="ocr-document-type" className="w-full">
                <SelectValue>
                  {(val) =>
                    val && String(val) in OCR_PARSERS
                      ? OCR_PARSERS[String(val) as OcrDocumentType].label
                      : OCR_PARSERS.driving_licence.label
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {OCR_DOCUMENT_TYPE_OPTIONS.map((option) => (
                  <SelectItem key={option.type} value={option.type}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-slate-500">{activeParser.description}</p>
          </div>

          {activeCameraSide ? (
            <CameraViewfinder
              sideLabel={
                activeCameraSide === "front" ? "Front side" : "Back side"
              }
              onCapture={(file) => {
                const targetSide = activeCameraSide;
                setActiveCameraSide(null);
                setSlotImage(targetSide, file);
              }}
              onFallbackToFilePicker={() => {
                setActiveCameraSide(null);
                fallbackPickerRef.current?.();
              }}
              onCancel={() => setActiveCameraSide(null)}
            />
          ) : (
            <>
              <ImageSlot
                title="Front side"
                subtitle="Ensure text and dates are sharp, flat, and well-lit."
                image={frontImage}
                disabled={isScanning}
                onOpenCamera={(fallback) => handleOpenCamera("front", fallback)}
                onPick={(file) => setSlotImage("front", file)}
                onClear={() => clearSlotImage("front")}
              />

              {showBackSlot || backImage ? (
                <ImageSlot
                  title="Back side (optional)"
                  subtitle="Useful if validity dates or details are printed on the back."
                  image={backImage}
                  disabled={isScanning}
                  onOpenCamera={(fallback) =>
                    handleOpenCamera("back", fallback)
                  }
                  onPick={(file) => setSlotImage("back", file)}
                  onClear={() => {
                    clearSlotImage("back");
                    setShowBackSlot(false);
                  }}
                />
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isScanning}
                  onClick={() => setShowBackSlot(true)}
                  className="h-8 px-2 text-xs text-primary hover:text-primary"
                >
                  + Add back side (optional)
                </Button>
              )}
            </>
          )}

          {isScanning && progress ? (
            <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                <span className="flex items-center gap-1.5">
                  <LoaderCircleIcon className="size-3.5 animate-spin text-primary" />
                  {progress.stage}
                </span>
                <span className="tabular-nums">{progress.progress}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-200"
                  style={{ width: `${progress.progress}%` }}
                />
              </div>
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={isScanning}
            onClick={() => handleOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!frontImage || isScanning || activeCameraSide !== null}
            onClick={handleScan}
          >
            {isScanning ? (
              <>
                <LoaderCircleIcon className="size-4 animate-spin" />
                Scanning…
              </>
            ) : (
              <>
                <ScanTextIcon className="size-4" />
                Scan &amp; pre-fill
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
