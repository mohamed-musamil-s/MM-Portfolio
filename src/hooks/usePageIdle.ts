"use client";

import { useSyncExternalStore } from "react";

/** The longest an idle callback may wait once the page has loaded. */
const IDLE_TIMEOUT_MS = 2000;

let idle = false;
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();

const onIdle = (run: () => void) => {
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(run, { timeout: IDLE_TIMEOUT_MS });
  } else {
    // Safari has no requestIdleCallback: the next task after load is close enough.
    window.setTimeout(run, 1);
  }
};

/**
 * Resolves once the page has fully loaded (the window `load` event) and the
 * browser then has a quiet moment. Work that nobody needs for the first paint
 * waits for this, so it never competes with the page's own scripts, fonts and
 * images: the chat bot, the offline service worker, the skill icons.
 */
export const whenPageIdle = (): Promise<void> => {
  pending ??= new Promise<void>((resolve) => {
    const settle = () =>
      onIdle(() => {
        idle = true;
        listeners.forEach((listener) => listener());
        resolve();
      });
    if (document.readyState === "complete") {
      settle();
    } else {
      window.addEventListener("load", settle, { once: true });
    }
  });
  return pending;
};

const subscribe = (onChange: () => void) => {
  listeners.add(onChange);
  void whenPageIdle();
  return () => listeners.delete(onChange);
};

/** True once the page has loaded and gone idle (see whenPageIdle). False on the server and during hydration. */
export const usePageIdle = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => idle,
    () => false,
  );
