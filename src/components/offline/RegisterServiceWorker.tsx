"use client";

import { useEffect } from "react";

/** Once per browser session the worker re-saves the offline page, so content edits reach it. */
const REFRESHED_KEY = "mm-offline-saved";
const WORKER_URL = "/sw.js";

const refreshOnce = (worker: ServiceWorker | null) => {
  try {
    if (!worker || sessionStorage.getItem(REFRESHED_KEY)) {
      return;
    }
    sessionStorage.setItem(REFRESHED_KEY, "1");
  } catch {
    // Storage blocked: refresh anyway; it's one page and its files.
  }
  worker?.postMessage({ type: "refresh-offline" });
};

/**
 * Registers the offline service worker (public/sw.js, docs/screens/OFFLINE_BUSINESS.md §2)
 * on every page. It only answers page loads that fail, with the saved offline page.
 */
export const RegisterServiceWorker = () => {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) {
      return;
    }
    navigator.serviceWorker
      .register(WORKER_URL, { scope: "/", updateViaCache: "none" })
      .then(() => navigator.serviceWorker.ready)
      .then((registration) => refreshOnce(registration.active))
      .catch(() => undefined);
  }, []);
  return null;
};
