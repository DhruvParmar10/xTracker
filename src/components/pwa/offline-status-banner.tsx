"use client";

import { useSyncExternalStore } from "react";
import { WifiOffIcon } from "lucide-react";

function subscribeOnlineStatus(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnlineSnapshot() {
  return navigator.onLine;
}

function getServerOnlineSnapshot() {
  return true;
}

export function OfflineStatusBanner() {
  const isOnline = useSyncExternalStore(
    subscribeOnlineStatus,
    getOnlineSnapshot,
    getServerOnlineSnapshot
  );

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      className="mb-4 flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900 shadow-xs"
    >
      <WifiOffIcon className="size-4 shrink-0 text-amber-600" />
      <span>
        You’re offline — showing your last cached workspace view. Edits will
        work once connected.
      </span>
    </div>
  );
}
