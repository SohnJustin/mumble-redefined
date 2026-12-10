"use client";

import { useEffect } from "react";

/**
 * Registers the service worker (public/sw.js) so the app can be
 * installed on a phone home screen. Registration failure is ignored —
 * the app works fine without it.
 */
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Offline support is a bonus, not a requirement.
      });
    }
  }, []);
  return null;
}
