"use client";

import { useRelativeTime } from "@/hooks/useRelativeTime";
import { cn } from "@/lib/shared/cn";
import type { ConversationChannel, ConversationSummary } from "@/lib/shared/contact/contact-schema";
import type { StudioShellContent } from "@/lib/shared/content/studio-shell-schema";
import { formatDateUtc } from "@/lib/shared/format";

/** Shared pieces of the Inbox chat workspace (docs/screens/STUDIO_INBOX_BUSINESS.md). */

export type InboxCopy = StudioShellContent["inbox"];
export type Filter = "all" | "unread" | "archived";

export const FILTERS: readonly Filter[] = ["all", "unread", "archived"];

/** Where conversations came from: the source filter (`all`, or one channel). */
export type Source = "all" | ConversationChannel;

export const SOURCES: readonly Source[] = ["all", "form", "assistant"];

export const matchesSource = (item: ConversationSummary, source: Source) => source === "all" || item.channel === source;

export const ENTER =
  "animate-in fill-mode-both duration-500 ease-out fade-in slide-in-from-bottom-2 motion-reduce:animate-none";

export const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (match, key: string) => String(values[key] ?? match));

/** Up to two initials ("Ada Lovelace" → "AL"). */
const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

export const matchesFilter = (item: ConversationSummary, filter: Filter) =>
  filter === "archived" ? item.status === "archived" : item.status === "open" && (filter === "all" || item.unread);

export const matchesQuery = (item: ConversationSummary, query: string) => {
  const needle = query.trim().toLowerCase();
  return (
    !needle || [item.name, item.email, item.topic, item.preview].some((value) => value.toLowerCase().includes(needle))
  );
};

const AVATAR_SIZES = { sm: "size-7 text-[0.625rem]", md: "size-10 text-xs", lg: "size-16 text-lg" } as const;

export const Avatar = ({
  name,
  unread,
  size = "md",
}: {
  name: string;
  unread?: boolean;
  size?: keyof typeof AVATAR_SIZES;
}) => (
  <span
    className={cn(
      "relative grid shrink-0 place-items-center rounded-full bg-linear-to-br from-primary to-aurora-indigo font-semibold text-primary-foreground",
      AVATAR_SIZES[size],
    )}
  >
    {initialsOf(name)}
    {unread ? (
      <span aria-hidden className="absolute -top-0.5 -right-0.5 size-3 rounded-full border-2 border-card bg-primary" />
    ) : null}
  </span>
);

export const When = ({ iso, className }: { iso: string; className?: string }) => {
  const label = useRelativeTime(iso);
  return (
    <time dateTime={iso} title={formatDateUtc(new Date(iso))} className={cn("tabular-nums", className)}>
      {label}
    </time>
  );
};
