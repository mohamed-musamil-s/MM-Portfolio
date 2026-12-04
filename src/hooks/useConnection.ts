"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ROUTES } from "@/lib/shared/routes";

/*
 * Whether the visitor can reach the site (docs/screens/OFFLINE_BUSINESS.md §2).
 * The browser's `offline` event or a failed check means offline; the `online`
 * event alone isn't trusted, it triggers a check against /api/ping. While
 * offline it checks again after 3, 5, then every 10 seconds.
 */

export type ConnectionStatus = "online" | "offline" | "checking";

export type Connection = {
  status: ConnectionStatus;
  /** When the last check finished (ms), or null before the first one. */
  lastCheckedAt: number | null;
  /** The wait before the next automatic check (ms timestamps), or null when none is scheduled. */
  nextCheck: { from: number; at: number } | null;
  /** Check right now (the TRY AGAIN button). Resolves true when the site answered. */
  checkNow: () => Promise<boolean>;
};

type ConnectionOptions = {
  /** The offline page starts offline and checks soon after it opens. */
  startOffline?: boolean;
  /** Off in the studio preview: no listeners, no checks. */
  enabled?: boolean;
  /** Called once each time the connection comes back after being offline. */
  onOnline?: () => void;
};

const RETRY_SECONDS = [3, 5, 10] as const;
const LAST_RETRY_SECONDS = 10;
const CHECK_TIMEOUT_MS = 4000;
/** The offline page lets its intro play before the first check. */
const FIRST_CHECK_MS = 1500;

/** Any answer within the timeout means the site is reachable, whatever its status code. */
const reachSite = async (): Promise<boolean> => {
  try {
    await fetch(ROUTES.api.ping, {
      method: "HEAD",
      cache: "no-store",
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    });
    return true;
  } catch {
    return false;
  }
};

export const useConnection = ({
  startOffline = false,
  enabled = true,
  onOnline,
}: ConnectionOptions = {}): Connection => {
  const [status, setStatus] = useState<ConnectionStatus>(startOffline ? "offline" : "online");
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);
  const [nextCheck, setNextCheck] = useState<Connection["nextCheck"]>(null);
  const checkRef = useRef<() => Promise<boolean>>(() => Promise.resolve(true));
  const onOnlineRef = useRef(onOnline);

  useEffect(() => {
    onOnlineRef.current = onOnline;
  });

  useEffect(() => {
    if (!enabled) {
      return;
    }
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
    let wasOffline = startOffline;
    let inFlight: Promise<boolean> | null = null;

    const scheduleRetry = () => {
      clearTimeout(retryTimer);
      const seconds = RETRY_SECONDS[failures] ?? LAST_RETRY_SECONDS;
      const from = Date.now();
      setNextCheck({ from, at: from + seconds * 1000 });
      retryTimer = setTimeout(() => void check(), seconds * 1000);
    };

    const settle = (reached: boolean) => {
      inFlight = null;
      if (cancelled) {
        return reached;
      }
      setLastCheckedAt(Date.now());
      if (reached) {
        failures = 0;
        setStatus("online");
        if (wasOffline) {
          wasOffline = false;
          onOnlineRef.current?.();
        }
        return reached;
      }
      wasOffline = true;
      setStatus("offline");
      scheduleRetry();
      failures += 1;
      return reached;
    };

    const check = (): Promise<boolean> => {
      if (inFlight) {
        return inFlight;
      }
      clearTimeout(retryTimer);
      setNextCheck(null);
      setStatus("checking");
      inFlight = reachSite().then(settle);
      return inFlight;
    };

    const goOffline = () => {
      wasOffline = true;
      failures = 0;
      setStatus("offline");
      scheduleRetry();
    };
    const handleOnline = () => void check();

    checkRef.current = check;
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", handleOnline);
    const firstTimer = setTimeout(
      () => {
        if (startOffline) {
          void check();
        } else if (!navigator.onLine) {
          goOffline();
        }
      },
      startOffline ? FIRST_CHECK_MS : 0,
    );

    return () => {
      cancelled = true;
      clearTimeout(retryTimer);
      clearTimeout(firstTimer);
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, [enabled, startOffline]);

  const checkNow = useCallback(() => checkRef.current(), []);
  return { status, lastCheckedAt, nextCheck, checkNow };
};
