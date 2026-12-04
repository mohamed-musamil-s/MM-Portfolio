"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRef, useState } from "react";
import { StatusDot } from "@/components/motion/StatusDot";
import { usePreviewMode } from "@/components/public/preview-mode";
import { useConnection } from "@/hooks/useConnection";
import { useMotionTheme } from "@/hooks/useMotionTheme";
import { EASE_PRINT } from "@/lib/motion/tokens";
import type { OfflineContent } from "@/lib/shared/content/offline-schema";

/** How long "back online" stays before the notice leaves. */
const BACK_ONLINE_MS = 2500;

/**
 * The small offline notice on public pages (docs/screens/OFFLINE_BUSINESS.md §2): bottom-left,
 * a paper tile on an ink plate. It appears when the connection drops while a page is open,
 * says "back online" when it returns, then leaves. It never blocks the page or takes focus.
 */
export const OfflineNotice = ({ copy }: { copy: OfflineContent["notice"] }) => {
  const { reducedMotion } = useMotionTheme();
  const [backOnline, setBackOnline] = useState(false);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const { status } = useConnection({
    enabled: !usePreviewMode(),
    onOnline: () => {
      setBackOnline(true);
      clearTimeout(leaveTimer.current);
      leaveTimer.current = setTimeout(() => setBackOnline(false), BACK_ONLINE_MS);
    },
  });
  const offline = status !== "online";
  const visible = offline || backOnline;

  return (
    <div className="pointer-events-none fixed bottom-4 left-4 z-30 max-w-[calc(100vw-6.5rem)] sm:bottom-6 sm:left-6 sm:max-w-80 print:hidden">
      <div role="status" aria-live="polite">
        <AnimatePresence>
          {visible ? (
            <motion.div
              key="notice"
              className="relative"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
              transition={{ duration: reducedMotion ? 0 : 0.4, ease: EASE_PRINT }}
            >
              <span aria-hidden className="absolute inset-0 translate-x-1 translate-y-1 bg-ink" />
              <div className="relative flex flex-col gap-1.5 border border-rule bg-paper px-4 py-3 text-ink">
                <span className="flex items-center gap-2.5 font-technical text-micro uppercase">
                  {offline ? <StatusDot /> : <span aria-hidden className="size-2.5 rounded-full bg-ink" />}
                  {offline ? copy.offline.title : copy.online.title}
                </span>
                {offline ? <p className="text-label leading-snug text-graphite">{copy.offline.body}</p> : null}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
};
