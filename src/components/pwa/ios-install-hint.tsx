"use client";

import { useState, useSyncExternalStore } from "react";
import { PlusSquareIcon, ShareIcon, XIcon } from "lucide-react";
import { shouldShowIosInstallHint } from "@/lib/pwa/install-hint";

const DISMISS_KEY = "x_tracker_ios_install_dismissed";
const emptySubscribe = () => () => {};

function getClientIosEligibility(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const isStandalone =
    nav.standalone === true ||
    window.matchMedia("(display-mode: standalone)").matches;
  let isDismissed = false;
  try {
    isDismissed = window.localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    isDismissed = false;
  }

  return shouldShowIosInstallHint({
    userAgent: nav.userAgent ?? "",
    maxTouchPoints: nav.maxTouchPoints ?? 0,
    isStandalone,
    isDismissed,
  });
}

export function IosInstallHint() {
  const [dismissedLocally, setDismissedLocally] = useState(false);
  const eligible = useSyncExternalStore(
    emptySubscribe,
    getClientIosEligibility,
    () => false
  );

  if (!eligible || dismissedLocally) {
    return null;
  }

  function handleDismiss() {
    setDismissedLocally(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Ignore storage failures in private browsing.
    }
  }

  return (
    <div className="mb-4 flex items-start justify-between gap-3 rounded-2xl border border-blue-200/80 bg-white/95 px-4 py-3 text-xs text-slate-700 shadow-xs">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
          <ShareIcon className="size-3.5" />
        </span>
        <div className="space-y-0.5 leading-relaxed">
          <p className="font-semibold text-slate-950">
            Install ExpiryVault on iPhone or iPad
          </p>
          <p className="text-slate-600">
            Tap <ShareIcon className="mx-0.5 inline size-3.5 text-blue-600" />{" "}
            <strong>Share</strong>, then{" "}
            <PlusSquareIcon className="mx-0.5 inline size-3.5 text-slate-700" />{" "}
            <strong>Add to Home Screen</strong> for app mode and offline access.
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss install hint"
        className="rounded-full p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
      >
        <XIcon className="size-4" />
      </button>
    </div>
  );
}
