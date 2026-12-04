"use client";

import { motion } from "motion/react";
import { StatusDot } from "@/components/motion/StatusDot";
import { StatusPillButton } from "@/components/ui/StatusPillButton";
import { useSecondClock } from "@/hooks/useSecondClock";
import type { OfflineContent } from "@/lib/shared/content/offline-schema";
import { useOfflineConnection } from "./ConnectionProvider";
import { OfflineIllustration } from "./OfflineIllustration";

/*
 * The live pieces of the offline screen (docs/screens/OFFLINE_BUSINESS.md §4):
 * header status, the drawing, TRY AGAIN and the footer readout. All read the one
 * connection check from <ConnectionProvider>.
 */

/** Keeps "checking" on screen long enough to read, even when the check fails at once. */
const MIN_CHECK_MS = 900;
/** After a successful TRY AGAIN the page reloads; the pill just keeps "checking" until then. */
const RELOAD_WAIT_MS = 5000;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const TIME_FORMAT: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit", second: "2-digit" };
const formatSeconds = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** Header: the dot pulses while offline and holds still once the connection is back. */
export const ConnectionStatus = ({ labels, announce }: { labels: OfflineContent["status"]; announce: string }) => {
  const { phase } = useOfflineConnection();
  return (
    <span className="flex items-center gap-3 font-technical text-micro whitespace-nowrap uppercase">
      {phase === "online" ? <span aria-hidden className="size-2.5 rounded-full bg-ink" /> : <StatusDot />}
      {labels[phase]}
      <span role="status" className="sr-only">
        {phase === "online" ? announce : ""}
      </span>
    </span>
  );
};

export const ConnectionDrawing = ({ code, className }: { code: string; className?: string }) => (
  <OfflineIllustration code={code} phase={useOfflineConnection().phase} className={className} />
);

export const TryAgain = ({
  labels,
  hint,
  revealDelay,
}: {
  labels: OfflineContent["action"];
  hint: string;
  revealDelay: number;
}) => {
  const { checkNow } = useOfflineConnection();
  return (
    // CSS entrance: it must show from the server HTML, before or without JavaScript.
    <div
      className="flex flex-wrap items-center gap-x-6 gap-y-3 motion-safe:animate-rise-in"
      style={{ animationDelay: `${revealDelay}s` }}
    >
      {/*
        The no-JavaScript fallback (ConnectionFallback) listens for clicks inside this. Its icon draws
        itself in once React runs; until then (or without JavaScript) it shows whole, not as a dash.
      */}
      <span data-try-again="" className="contents [html:not([data-connection-live])_&_path]:[stroke-dasharray:none]">
        <StatusPillButton
          labels={labels}
          onAction={async () => {
            const [reached] = await Promise.all([checkNow(), wait(MIN_CHECK_MS)]);
            if (reached) {
              await wait(RELOAD_WAIT_MS);
            }
          }}
        />
      </span>
      <p className="max-w-[34ch] min-w-0 flex-1 basis-56 text-label leading-snug text-graphite max-lg:[@media(max-height:760px)]:hidden">
        {hint}
      </p>
    </div>
  );
};

/** Footer row: when it last checked, the countdown to the next check (orange line), the small print. */
export const ConnectionFooter = ({ labels, note }: { labels: OfflineContent["footer"]; note: string }) => {
  const { lastCheckedAt, nextCheck } = useOfflineConnection();
  const now = useSecondClock();
  const lastChecked =
    lastCheckedAt === null ? "--:--:--" : new Date(lastCheckedAt).toLocaleTimeString(undefined, TIME_FORMAT);
  const waiting = nextCheck !== null && now !== null;
  const secondsLeft = waiting ? Math.max(0, Math.ceil((nextCheck.at - now) / 1000)) : 0;
  const progress = waiting ? Math.min(1, Math.max(0, (now - nextCheck.from) / (nextCheck.at - nextCheck.from))) : 0;

  return (
    <footer className="grid grid-cols-2 border-t border-ink/15 sm:grid-cols-3">
      <div className="flex flex-col gap-2 py-5 pr-6 lg:py-7 [@media(max-height:820px)]:lg:py-5">
        <span className="font-technical text-micro text-graphite uppercase">{labels.lastChecked}</span>
        <span className="font-technical text-label tabular-nums">{lastChecked}</span>
      </div>
      <div className="flex flex-col gap-2 border-l border-ink/15 py-5 pl-6 lg:py-7 lg:pl-10 [@media(max-height:820px)]:lg:py-5">
        <span className="font-technical text-micro text-graphite uppercase">{labels.nextCheck}</span>
        <span className="font-technical text-label tabular-nums">{waiting ? formatSeconds(secondsLeft) : "-:--"}</span>
        <span aria-hidden className="relative mt-1 h-0.5 w-full max-w-40 overflow-hidden bg-ink/10">
          <motion.span
            className="absolute inset-0 origin-left bg-signal"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: progress }}
            transition={{ duration: progress === 0 ? 0 : 0.9, ease: "linear" }}
          />
        </span>
      </div>
      <div className="hidden items-end justify-end border-l border-ink/15 py-5 pl-6 sm:flex lg:py-7 [@media(max-height:820px)]:lg:py-5">
        <span className="font-technical text-micro text-graphite uppercase">{note}</span>
      </div>
    </footer>
  );
};
