"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/shared/cn";

/*
 * Email links that work without a mail app. A `mailto:` click hands the
 * address to the default mail app; on a Mac that is Apple Mail, which most
 * visitors never set up (they use Gmail or Outlook in the browser), so the
 * click seems to do nothing. These links still open the mail app, and also
 * copy the address and say so for a moment.
 */

const SHOWN_MS = 2200;

const addressOf = (href: string) => decodeURIComponent(href.replace(/^mailto:/i, "").split("?")[0] ?? "");

export const isMailto = (href: string) => /^mailto:/i.test(href);

/** Copies the link's address on click (the mailto still opens); `copied` is true for a moment after. */
export const useEmailCopy = (href: string) => {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const onClick = () => {
    const address = addressOf(href);
    if (!address || !navigator.clipboard) return;
    void navigator.clipboard.writeText(address).then(
      () => {
        setCopied(true);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setCopied(false), SHOWN_MS);
      },
      () => undefined,
    );
  };

  return { copied, onClick };
};

/** The "copied" note: a small ink tag above the link, announced politely to screen readers. */
export const CopiedNote = ({ copied, label, className }: { copied: boolean; label: string; className?: string }) => (
  <span
    role="status"
    aria-live="polite"
    className={cn(
      "pointer-events-none absolute bottom-full left-0 mb-2 rounded-full bg-ink px-2.5 py-1 font-technical text-micro whitespace-nowrap text-paper uppercase transition-[opacity,transform] duration-300 ease-print",
      copied ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0",
      className,
    )}
  >
    {copied ? label : ""}
  </span>
);
