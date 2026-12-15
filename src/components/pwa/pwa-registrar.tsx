"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export function PwaRegistrar() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    // In local development, unregister any existing SW and clear caches so
    // non-hashed Turbopack dev chunks never cause SSR/client hydration mismatches.
    if (process.env.NODE_ENV !== "production") {
      navigator.serviceWorker
        .getRegistrations()
        .then((registrations) =>
          Promise.all(registrations.map((reg) => reg.unregister()))
        )
        .catch(() => {});

      if ("caches" in window) {
        caches
          .keys()
          .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
          .catch(() => {});
      }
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
