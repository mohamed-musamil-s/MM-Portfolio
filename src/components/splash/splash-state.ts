"use client";

import { useSyncExternalStore } from "react";

/*
 * How the page underneath hands over from the name splash.
 *   ready    the page may start its own entrance: once the splash starts its
 *            exit, or straight away when no splash plays. Page sections read
 *            it with `useIntroReady()` so their entrances are seen, not
 *            played behind the splash.
 *   handoff  the splash is flying its "MM." onto the navbar logo, so the
 *            navbar must not drop its own logo in (it would be a second one).
 *   landed   the flight is over and the splash is gone: the navbar logo shows
 *            exactly where the flying mark came to rest.
 */

type IntroState = { ready: boolean; handoff: boolean; landed: boolean };

let state: IntroState = { ready: false, handoff: false, landed: false };
const SERVER_STATE: IntroState = { ready: false, handoff: false, landed: false };
const listeners = new Set<() => void>();

const update = (next: Partial<IntroState>) => {
  const merged = { ...state, ...next };
  if (merged.ready === state.ready && merged.handoff === state.handoff && merged.landed === state.landed) {
    return;
  }
  state = merged;
  listeners.forEach((listener) => listener());
};

/** No splash (or a preview): the page enters on its own. */
export const markIntroReady = () => update({ ready: true });

/** The splash starts its exit and will land its logo on the navbar. */
export const markLogoHandoff = () => update({ ready: true, handoff: true });

/** The flight is over and the splash has gone. */
export const markLogoLanded = () => update({ landed: true });

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useIntroState = (): IntroState =>
  useSyncExternalStore(
    subscribe,
    () => state,
    () => SERVER_STATE,
  );

export const useIntroReady = (): boolean => useIntroState().ready;
