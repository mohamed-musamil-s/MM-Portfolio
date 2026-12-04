"use client";

import { Bot, Inbox, Mail, Search } from "lucide-react";
import { cn } from "@/lib/shared/cn";
import type { ConversationSummary } from "@/lib/shared/contact/contact-schema";
import { Avatar, fill, FILTERS, SOURCES, When, type Filter, type InboxCopy, type Source } from "./inbox-kit";

/** The Inbox's conversations column: search, filter pills, the source filter and the rows. */

const SOURCE_ICONS = { all: Inbox, form: Mail, assistant: Bot } satisfies Record<Source, typeof Inbox>;

type ConversationListProps = {
  copy: InboxCopy;
  label: string;
  items: ConversationSummary[];
  shown: ConversationSummary[];
  counts: Record<Filter, number>;
  filter: Filter;
  source: Source;
  query: string;
  openId: string | null;
  onFilter: (filter: Filter) => void;
  onSource: (source: Source) => void;
  onQuery: (query: string) => void;
  onOpen: (id: string) => void;
};

const Row = ({
  item,
  active,
  copy,
  onOpen,
}: {
  item: ConversationSummary;
  active: boolean;
  copy: InboxCopy;
  onOpen: (id: string) => void;
}) => (
  <li>
    <button
      type="button"
      onClick={() => onOpen(item.id)}
      aria-current={active ? "true" : undefined}
      className={cn(
        "relative flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none",
        active
          ? "bg-primary/[0.08] before:absolute before:inset-y-3 before:left-0 before:w-0.5 before:rounded-full before:bg-primary"
          : "hover:bg-muted/70",
      )}
    >
      <Avatar name={item.name} unread={item.unread} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-baseline justify-between gap-2">
          <span className={cn("truncate text-sm", item.unread ? "font-semibold text-foreground" : "font-medium")}>
            {item.name}
          </span>
          <When
            iso={item.lastMessageAt}
            className={cn(
              "shrink-0 text-[0.6875rem]",
              item.unread ? "font-semibold text-primary" : "text-muted-foreground",
            )}
          />
        </span>
        <span className="flex min-w-0 items-center gap-1.5">
          {item.channel === "assistant" ? (
            <span className="flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-1.5 text-[0.625rem] leading-4 font-medium text-primary">
              <Bot aria-hidden className="size-3" />
              {copy.bot.tag}
            </span>
          ) : null}
          <span className="truncate text-xs font-medium text-foreground/80">{item.topic || copy.noTopic}</span>
        </span>
        <span className="flex items-center gap-2">
          <span
            className={cn("line-clamp-1 flex-1 text-xs", item.unread ? "text-foreground" : "text-muted-foreground")}
          >
            {item.preview}
          </span>
          {item.messageCount > 1 ? (
            <span
              aria-label={fill(copy.messageCount, { n: item.messageCount })}
              className="shrink-0 rounded-full bg-muted px-1.5 text-[0.625rem] leading-4 font-semibold text-muted-foreground tabular-nums"
            >
              {item.messageCount}
            </span>
          ) : null}
        </span>
      </span>
    </button>
  </li>
);

export const ConversationList = ({
  copy,
  label,
  items,
  shown,
  counts,
  filter,
  source,
  query,
  openId,
  onFilter,
  onSource,
  onQuery,
  onOpen,
}: ConversationListProps) => (
  <>
    <div className="flex flex-col gap-3 border-b border-border p-3">
      <label className="relative block">
        <span className="sr-only">{copy.search}</span>
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <input
          type="search"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder={copy.search}
          className="h-9 w-full rounded-full border border-input bg-background pr-3 pl-9 text-sm placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
        />
      </label>
      <div role="tablist" aria-label={label} className="flex gap-1.5">
        {FILTERS.map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={filter === key}
            onClick={() => onFilter(key)}
            className={cn(
              "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none",
              filter === key
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {copy.filters[key]}
            <span className={cn("tabular-nums", filter === key ? "opacity-80" : "text-muted-foreground")}>
              {counts[key]}
            </span>
          </button>
        ))}
      </div>
      {/* Source: where the conversations came from; combines with the pills and the search. */}
      <div
        role="radiogroup"
        aria-label={copy.sources.label}
        className="grid grid-cols-3 gap-0.5 rounded-lg bg-muted p-0.5"
      >
        {SOURCES.map((key) => {
          const Icon = SOURCE_ICONS[key];
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={source === key}
              onClick={() => onSource(key)}
              className={cn(
                "flex min-w-0 items-center justify-center gap-1 rounded-md px-1 py-1.5 text-[0.6875rem] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none",
                source === key ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon aria-hidden className={cn("size-3.5 shrink-0", source === key && "text-primary")} />
              <span className="truncate">{copy.sources[key]}</span>
            </button>
          );
        })}
      </div>
    </div>
    {shown.length === 0 ? (
      <p className="m-auto max-w-xs p-6 text-center text-sm text-muted-foreground">
        {items.length === 0 ? copy.empty : copy.emptyFilter}
      </p>
    ) : (
      <ul className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto p-2">
        {shown.map((item) => (
          <Row key={item.id} item={item} active={openId === item.id} copy={copy} onOpen={onOpen} />
        ))}
      </ul>
    )}
  </>
);
