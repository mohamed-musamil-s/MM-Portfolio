"use client";

import { Archive, ArchiveRestore, ArrowLeft, Bot, Info, Mail, MailOpen, SendHorizontal } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/studio/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/studio/ui/tooltip";
import { cn } from "@/lib/shared/cn";
import type { Conversation, ConversationMessage } from "@/lib/shared/contact/contact-schema";
import { formatDateUtc } from "@/lib/shared/format";
import { Avatar, ENTER, fill, type InboxCopy } from "./inbox-kit";

/*
 * The open conversation as a chat: header, thread (day separators, messages
 * grouped by sender) and the docked composer. The portfolio chat bot's answers
 * show as their own sender (SENDERS.bot); studio replies plug in through the
 * composer, until then disabled, and Reply by email answers.
 */

type Sender = ConversationMessage["from"];
type Side = "start" | "end";

/** How each sender looks in the thread: its side, bubble and avatar (the visitor's initials, the bot icon or none). */
const SENDERS: Record<Sender, { side: Side; bubble: string; avatar: "visitor" | "bot" | null }> = {
  visitor: { side: "start", bubble: "border border-border bg-card text-foreground", avatar: "visitor" },
  owner: { side: "end", bubble: "bg-primary text-primary-foreground", avatar: null },
  bot: { side: "end", bubble: "border border-primary/25 bg-primary/[0.08] text-foreground", avatar: "bot" },
};

const BotAvatar = () => (
  <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
    <Bot className="size-4" />
  </span>
);

/** Messages from one sender this close together form one group. */
const GROUP_GAP_MS = 5 * 60 * 1000;

type Group = { from: Sender; messages: ConversationMessage[] };
type Day = { key: string; date: Date; groups: Group[] };

const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

/** Days, newest last, each holding runs of messages from the same sender. */
const toDays = (messages: ConversationMessage[]): Day[] =>
  messages.reduce<Day[]>((days, message) => {
    const date = new Date(message.at);
    const day = days.at(-1);
    if (!day || day.key !== dayKey(date)) {
      return [...days, { key: dayKey(date), date, groups: [{ from: message.from, messages: [message] }] }];
    }
    const group = day.groups.at(-1);
    const last = group?.messages.at(-1);
    if (group && last && group.from === message.from && date.getTime() - new Date(last.at).getTime() < GROUP_GAP_MS) {
      group.messages.push(message);
    } else {
      day.groups.push({ from: message.from, messages: [message] });
    }
    return days;
  }, []);

const FULL_DATE = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" });
const CLOCK = new Intl.DateTimeFormat("en", { hour: "2-digit", minute: "2-digit" });

const dayLabel = (date: Date, copy: InboxCopy) => {
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (dayKey(date) === dayKey(today)) return copy.days.today;
  if (dayKey(date) === dayKey(yesterday)) return copy.days.yesterday;
  return FULL_DATE.format(date);
};

/** Bubble corners: the ones facing the sender's side tighten where bubbles of a group meet. */
const corners = (side: Side, index: number, count: number) => {
  const first = index === 0;
  const last = index === count - 1;
  if (side === "start") return cn(last && "rounded-bl-md", !first && "rounded-tl-md");
  return cn(last && "rounded-br-md", !first && "rounded-tr-md");
};

const MessageGroup = ({ group, name, copy, order }: { group: Group; name: string; copy: InboxCopy; order: number }) => {
  const sender = SENDERS[group.from];
  const end = sender.side === "end";
  const lastAt = group.messages.at(-1)?.at ?? "";
  return (
    <li
      className={cn(
        "flex max-w-[min(85%,36rem)] items-end gap-2",
        end ? "flex-row-reverse self-end" : "self-start",
        ENTER,
      )}
      style={{ animationDelay: `${Math.min(order * 40, 320)}ms` }}
    >
      {sender.avatar === "visitor" ? <Avatar name={name} size="sm" /> : null}
      {sender.avatar === "bot" ? <BotAvatar /> : null}
      <div className={cn("flex min-w-0 flex-col gap-1", end && "items-end")}>
        {group.messages.map((message, index) => (
          <p
            key={`${message.at}-${index}`}
            className={cn(
              "rounded-2xl px-4 py-2.5 text-sm leading-relaxed [overflow-wrap:anywhere] whitespace-pre-line",
              sender.bubble,
              corners(sender.side, index, group.messages.length),
            )}
          >
            {message.body}
          </p>
        ))}
        <span className="px-1 text-[0.6875rem] text-muted-foreground">
          {group.from === "visitor" ? name : group.from === "bot" ? copy.bot.sender : copy.you} ·{" "}
          <time dateTime={lastAt} title={formatDateUtc(new Date(lastAt))} className="tabular-nums">
            {CLOCK.format(new Date(lastAt))}
          </time>
        </span>
      </div>
    </li>
  );
};

type ChatThreadProps = {
  conversation: Conversation;
  copy: InboxCopy;
  busy: boolean;
  onBack: () => void;
  onDetails: () => void;
  onToggleUnread: () => void;
  onToggleArchive: () => void;
};

export const ChatThread = ({
  conversation,
  copy,
  busy,
  onBack,
  onDetails,
  onToggleUnread,
  onToggleArchive,
}: ChatThreadProps) => {
  const archived = conversation.status === "archived";
  const subject = fill(copy.replySubject, { topic: conversation.topic || copy.noTopic });
  const days = toDays(conversation.messages);
  // Each day's first group number, so groups rise in one after another across days.
  const firstGroup = days.map((_, index) => days.slice(0, index).reduce((count, day) => count + day.groups.length, 0));
  const thread = useRef<HTMLOListElement>(null);

  // Open on the newest message, like a chat.
  useEffect(() => {
    const list = thread.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [conversation.id, conversation.messages.length]);

  const actions = [
    {
      label: conversation.unread ? copy.markRead : copy.markUnread,
      Icon: conversation.unread ? MailOpen : Mail,
      run: onToggleUnread,
      className: "hidden sm:inline-flex xl:hidden",
    },
    {
      label: archived ? copy.restore : copy.archive,
      Icon: archived ? ArchiveRestore : Archive,
      run: onToggleArchive,
      className: "xl:hidden",
    },
    { label: copy.details.open, Icon: Info, run: onDetails, className: "xl:hidden" },
  ];

  return (
    <article key={conversation.id} className={cn("flex min-h-0 flex-1 flex-col", ENTER)}>
      <header className="flex items-center justify-between gap-3 border-b border-border px-3 py-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-3">
          <Button variant="ghost" size="icon-sm" onClick={onBack} aria-label={copy.back} className="lg:hidden">
            <ArrowLeft aria-hidden />
          </Button>
          <Avatar name={conversation.name} />
          <div className="flex min-w-0 flex-col">
            <h2 className="flex items-center gap-2 truncate text-sm font-semibold">
              <span className="truncate">{conversation.name}</span>
              {conversation.channel === "assistant" ? (
                <span className="flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[0.625rem] font-medium text-primary">
                  <Bot aria-hidden className="size-3" />
                  {copy.bot.tag}
                </span>
              ) : null}
              {archived ? (
                <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[0.625rem] font-medium text-muted-foreground">
                  {copy.filters.archived}
                </span>
              ) : null}
            </h2>
            <p className="truncate text-xs text-muted-foreground">
              {conversation.topic || copy.noTopic}
              {conversation.email ? (
                <span className="hidden sm:inline">
                  {" · "}
                  <span className="font-code">{conversation.email}</span>
                </span>
              ) : null}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {actions.map(({ label, Icon, run, className }) => (
            <Tooltip key={label}>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={run}
                  disabled={busy && Icon !== Info}
                  aria-label={label}
                  className={className}
                >
                  <Icon aria-hidden />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{label}</TooltipContent>
            </Tooltip>
          ))}
        </div>
      </header>

      <ol
        ref={thread}
        aria-label={conversation.name}
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto bg-muted/40 px-3 py-5 sm:px-6"
      >
        {/* mt-auto: a short thread sits at the bottom, by the composer, like a chat. */}
        <li className="mt-auto self-center rounded-full bg-card px-3 py-1 text-[0.6875rem] text-muted-foreground shadow-xs">
          {copy.started}
        </li>
        {days.map((day, dayIndex) => (
          <li key={day.key} className="flex flex-col gap-4">
            <p className="flex items-center gap-3 text-[0.6875rem] font-medium text-muted-foreground">
              <span aria-hidden className="h-px flex-1 bg-border" />
              <time dateTime={day.date.toISOString()}>{dayLabel(day.date, copy)}</time>
              <span aria-hidden className="h-px flex-1 bg-border" />
            </p>
            <ol className="flex flex-col gap-4">
              {day.groups.map((group, index) => (
                <MessageGroup
                  key={`${group.from}-${group.messages[0]?.at}`}
                  group={group}
                  name={conversation.name}
                  copy={copy}
                  order={(firstGroup[dayIndex] ?? 0) + index}
                />
              ))}
            </ol>
          </li>
        ))}
      </ol>

      <footer className="flex flex-col gap-2 border-t border-border bg-card p-3 sm:p-4">
        <div className="flex items-end gap-2 rounded-2xl border border-input bg-background p-1.5 pl-4">
          <textarea
            disabled
            rows={1}
            placeholder={copy.composer.placeholder}
            aria-label={copy.composer.placeholder}
            className="min-h-9 flex-1 resize-none bg-transparent py-2 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
          />
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex">
                <Button size="icon-sm" disabled aria-label={`${copy.composer.send} (${copy.composer.soon})`}>
                  <SendHorizontal aria-hidden />
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent>{copy.composer.soon}</TooltipContent>
          </Tooltip>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 sm:flex-nowrap">
          <p className="min-w-0 flex-1 text-[0.6875rem] leading-relaxed text-muted-foreground">
            {conversation.email ? copy.replyNote : copy.bot.noEmail}
          </p>
          {/* A chat bot conversation has no address to write to. */}
          {conversation.email ? (
            <Button asChild size="sm" className="shrink-0">
              <a href={`mailto:${conversation.email}?subject=${encodeURIComponent(subject)}`}>
                <Mail aria-hidden />
                {copy.replyByEmail}
              </a>
            </Button>
          ) : null}
        </div>
      </footer>
    </article>
  );
};
