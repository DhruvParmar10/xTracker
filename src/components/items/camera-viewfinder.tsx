"use client";

import { useEffect, useRef, useState } from "react";
import {
  CameraIcon,
  FolderOpenIcon,
  LoaderCircleIcon,
  RefreshCwIcon,
  XIcon,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

type CameraViewfinderProps = {
  sideLabel: string;
  onCapture: (file: File) => void;
  onFallbackToFilePicker: () => void;
  onCancel: () => void;
};

function stopMediaStream(stream: MediaStream | null) {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

function formatCameraError(error: unknown): string {
  if (error instanceof DOMException) {
    if (
      error.name === "NotAllowedError" ||
      error.name === "PermissionDeniedError"
    ) {
      return "Camera permission was denied. Allow camera access in your browser settings or upload an image file instead.";
    }
    if (
      error.name === "NotFoundError" ||
      error.name === "DevicesNotFoundError"
    ) {
      return "No camera was found on this device. You can upload an image file instead.";
    }
    if (error.name === "NotReadableError" || error.name === "TrackStartError") {
      return "Your camera is already in use by another application.";
    }
  }
  return "Could not start the camera. You can upload an image file instead.";
}

export function CameraViewfinder({
  sideLabel,
  onCapture,
  onFallbackToFilePicker,
  onCancel,
}: CameraViewfinderProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<"environment" | "user">(
    "environment"
  );
  const [isReady, setIsReady] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const videoEl = videoRef.current;

    async function startStream() {
      stopMediaStream(streamRef.current);
      streamRef.current = null;

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });

        if (cancelled) {
          stopMediaStream(stream);
          return;
        }

        streamRef.current = stream;
        if (videoEl) {
          videoEl.srcObject = stream;
          await videoEl.play().catch(() => {});
        }
      } catch (err) {
        if (!cancelled) {
          setCameraError(formatCameraError(err));
        }
      }
    }

    void startStream();

    return () => {
      cancelled = true;
      stopMediaStream(streamRef.current);
      streamRef.current = null;
      if (videoEl) {
        videoEl.srcObject = null;
      }
    };
  }, [facingMode]);

  function handleSwitchCamera() {
    setIsReady(false);
    setCameraError(null);
    setFacingMode((prev) => (prev === "environment" ? "user" : "environment"));
  }

  function handleCapture() {
    const videoEl = videoRef.current;
    if (!videoEl || !isReady || isCapturing) {
      return;
    }

    const width = videoEl.videoWidth;
    const height = videoEl.videoHeight;
    if (!width || !height) {
      setCameraError("Camera frame is not ready yet. Try again in a moment.");
      return;
    }

    setIsCapturing(true);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");

    if (!ctx) {
      setIsCapturing(false);
      setCameraError("Canvas capture is unavailable in this browser.");
      return;
    }

    ctx.drawImage(videoEl, 0, 0, width, height);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setIsCapturing(false);
          setCameraError("Could not capture photo from camera.");
          return;
        }

        stopMediaStream(streamRef.current);
        streamRef.current = null;
        const file = new File([blob], `document-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        setIsCapturing(false);
        onCapture(file);
      },
      "image/jpeg",
      0.92
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-950 p-3 text-white">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-200">
          Camera · {sideLabel}
        </span>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleSwitchCamera}
            disabled={isCapturing}
            className="h-7 rounded-lg px-2 text-xs text-slate-200 hover:bg-slate-800 hover:text-white"
          >
            <RefreshCwIcon className="size-3.5" />
            Flip
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onCancel}
            disabled={isCapturing}
            className="h-7 rounded-lg px-2 text-xs text-slate-200 hover:bg-slate-800 hover:text-white"
          >
            <XIcon className="size-3.5" />
            Cancel
          </Button>
        </div>
      </div>

      {cameraError ? (
        <div className="space-y-2.5 rounded-lg bg-slate-900 p-3">
          <Alert variant="destructive">
            <AlertDescription>{cameraError}</AlertDescription>
          </Alert>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onFallbackToFilePicker}
            className="w-full rounded-lg"
          >
            <FolderOpenIcon className="size-4" />
            Choose image from folder instead
          </Button>
        </div>
      ) : (
        <>
          <div className="relative overflow-hidden rounded-lg bg-black">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              onLoadedMetadata={() => setIsReady(true)}
              className="aspect-video w-full object-cover"
            />
            {!isReady ? (
              <div className="absolute inset-0 flex items-center justify-center bg-slate-950/80 text-xs text-slate-300">
                <LoaderCircleIcon className="mr-2 size-4 animate-spin" />
                Starting camera…
              </div>
            ) : (
              <div className="pointer-events-none absolute inset-4 rounded-xl border-2 border-dashed border-white/60" />
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-slate-300">
              Hold card flat inside the frame with even lighting.
            </p>
            <Button
              type="button"
              onClick={handleCapture}
              disabled={!isReady || isCapturing}
              className="shrink-0 rounded-full px-4"
            >
              {isCapturing ? (
                <>
                  <LoaderCircleIcon className="size-4 animate-spin" />
                  Capturing…
                </>
              ) : (
                <>
                  <CameraIcon className="size-4" />
                  Capture photo
                </>
              )}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
