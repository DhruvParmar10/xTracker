"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export function PwaRegistrar() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    navigator.serviceWorker
      .register("/sw.js", {
        scope: "/",
        updateViaCache: "none",
      })
      .then((registration) => {
        if (pathname === "/login") {
          registration.active?.postMessage({ type: "CLEAR_PAGES_CACHE" });
          navigator.serviceWorker.controller?.postMessage({
            type: "CLEAR_PAGES_CACHE",
          });
        }
      })
      .catch(() => {
        // Registration can fail cleanly in restricted or incognito contexts.
      });
  }, [pathname]);

  return null;
}
