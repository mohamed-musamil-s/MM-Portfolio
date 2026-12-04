"use client";

import { createContext, use, useEffect, useState, type ReactNode } from "react";
import { usePreviewMode } from "@/components/public/preview-mode";
import { useConnection, type Connection } from "@/hooks/useConnection";
import { ROUTES } from "@/lib/shared/routes";
import { CONNECTION_LIVE_ATTRIBUTE } from "./ConnectionFallback";
import type { DrawingPhase } from "./OfflineIllustration";

/** Long enough to see the plug go in and hear the announcement before the reload. */
const RELOAD_DELAY_MS = 1400;

type OfflineConnection = Connection & {
  /** offline → checking → online, for the status label and the drawing. */
  phase: DrawingPhase;
};

const ConnectionContext = createContext<OfflineConnection | null>(null);

/**
 * One connection check for the whole offline screen (docs/screens/OFFLINE_BUSINESS.md §2).
 * When the site answers again it shows "back online", then reloads the address the visitor
 * asked for; on /offline itself it goes to the home page instead, so it never loops.
 * The studio preview never checks (and never reloads).
 */
export const ConnectionProvider = ({ children }: { children: ReactNode }) => {
  const [reconnected, setReconnected] = useState(false);
  const connection = useConnection({
    startOffline: true,
    enabled: !usePreviewMode(),
    onOnline: () => {
      setReconnected(true);
      window.setTimeout(() => {
        if (window.location.pathname === ROUTES.offline) {
          window.location.replace(ROUTES.home);
        } else {
          window.location.reload();
        }
      }, RELOAD_DELAY_MS);
    },
  });
  const phase: DrawingPhase = reconnected ? "online" : connection.status === "checking" ? "checking" : "offline";

  // React is running: the no-JavaScript fallback (ConnectionFallback) stands down.
  useEffect(() => {
    document.documentElement.setAttribute(CONNECTION_LIVE_ATTRIBUTE, "");
    return () => document.documentElement.removeAttribute(CONNECTION_LIVE_ATTRIBUTE);
  }, []);

  return <ConnectionContext value={{ ...connection, phase }}>{children}</ConnectionContext>;
};

export const useOfflineConnection = (): OfflineConnection => {
  const value = use(ConnectionContext);
  if (!value) {
    throw new Error("useOfflineConnection must be used inside <ConnectionProvider>.");
  }
  return value;
};
