"use client";

export type OcrProgress = {
  stage: string;
  progress: number; // 0 to 100
  imageIndex: number;
  imageCount: number;
};

const MAX_OCR_DIMENSION = 1800;
const MIN_OCR_DIMENSION = 900;

async function loadImageSource(file: File): Promise<{
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file);
    return {
      width: bitmap.width,
      height: bitmap.height,
      draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
      cleanup: () => bitmap.close(),
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("Could not decode image file."));
      element.src = objectUrl;
    });

    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

/**
 * Resize and enhance contrast on an offscreen canvas so mobile camera photos
 * run quickly and cleanly through Tesseract.js in the browser.
 */
export async function preprocessImageForOcr(
  file: File
): Promise<HTMLCanvasElement> {
  const source = await loadImageSource(file);
  try {
    const maxSide = Math.max(source.width, source.height);
    if (maxSide <= 0) {
      throw new Error("Image has empty dimensions.");
    }

    let scale = 1;
    if (maxSide > MAX_OCR_DIMENSION) {
      scale = MAX_OCR_DIMENSION / maxSide;
    } else if (maxSide < MIN_OCR_DIMENSION) {
      scale = Math.min(2, MIN_OCR_DIMENSION / maxSide);
    }

    const targetWidth = Math.max(1, Math.round(source.width * scale));
    const targetHeight = Math.max(1, Math.round(source.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      throw new Error("Canvas 2D context is unavailable in this browser.");
    }

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    source.draw(ctx, targetWidth, targetHeight);

    // Universal grayscale + mild contrast boost (works across iOS Safari & desktop).
    const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight);
    const data = imageData.data;
    const contrast = 1.28;
    const intercept = 128 * (1 - contrast);

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i] ?? 0;
      const g = data[i + 1] ?? 0;
      const b = data[i + 2] ?? 0;
      const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
      const boosted = Math.max(
        0,
        Math.min(255, Math.round(luminance * contrast + intercept))
      );
      data[i] = boosted;
      data[i + 1] = boosted;
      data[i + 2] = boosted;
    }

    ctx.putImageData(imageData, 0, 0);
    return canvas;
  } finally {
    source.cleanup();
  }
}

function formatTesseractStatus(status: string): string {
  switch (status) {
    case "loading tesseract core":
      return "Loading OCR engine…";
    case "initializing tesseract":
      return "Initializing OCR engine…";
    case "loading language traineddata":
      return "Downloading English OCR data…";
    case "initializing api":
      return "Preparing text recognition…";
    case "recognizing text":
      return "Reading document text…";
    default:
      return "Processing image…";
  }
}

/**
 * Lazy-load Tesseract.js from CDN on demand, process 1 or 2 document photos,
 * and return the merged raw text and average confidence.
 */
export async function runClientOcr(
  files: File[],
  onProgress?: (progress: OcrProgress) => void
): Promise<{ text: string; confidence: number }> {
  if (files.length === 0) {
    throw new Error("Select at least one image to scan.");
  }

  const { createWorker } = await import("tesseract.js");

  let activeImageIndex = 0;
  const imageCount = files.length;

  const worker = await createWorker("eng", undefined, {
    logger: (message) => {
      if (!onProgress) return;
      const stage = formatTesseractStatus(message.status);
      const rawPct =
        typeof message.progress === "number" ? message.progress : 0;
      const overallPct =
        message.status === "recognizing text"
          ? Math.round(
              ((activeImageIndex + rawPct) / Math.max(1, imageCount)) * 100
            )
          : Math.round(rawPct * 20);

      onProgress({
        stage,
        progress: Math.max(5, Math.min(99, overallPct)),
        imageIndex: activeImageIndex,
        imageCount,
      });
    },
  });

  try {
    const texts: string[] = [];
    const confidences: number[] = [];

    for (let i = 0; i < files.length; i += 1) {
      activeImageIndex = i;
      const file = files[i];
      if (!file) continue;

      onProgress?.({
        stage:
          imageCount > 1
            ? `Preparing image ${i + 1} of ${imageCount}…`
            : "Preparing image…",
        progress: Math.round((i / imageCount) * 100),
        imageIndex: i,
        imageCount,
      });

      const canvas = await preprocessImageForOcr(file);
      const result = await worker.recognize(canvas);
      const text = result.data.text?.trim() ?? "";
      if (text) {
        texts.push(text);
      }
      if (typeof result.data.confidence === "number") {
        confidences.push(result.data.confidence);
      }
    }

    onProgress?.({
      stage: "Extracting fields…",
      progress: 100,
      imageIndex: imageCount - 1,
      imageCount,
    });

    const avgConfidence =
      confidences.length > 0
        ? Math.round(
            confidences.reduce((sum, val) => sum + val, 0) / confidences.length
          )
        : 0;

    return {
      text: texts.join("\n"),
      confidence: avgConfidence,
    };
  } finally {
    await worker.terminate();
  }
}
