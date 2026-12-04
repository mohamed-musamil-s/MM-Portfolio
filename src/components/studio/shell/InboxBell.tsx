"use client";

import { ArrowRight, Bell, BellCheck, BellRing, Bot } from "lucide-react";
import { AnimatePresence, motion, useAnimate, useReducedMotion, type Transition } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type MouseEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/studio/ui/dropdown-menu";
import { useRelativeTime } from "@/hooks/useRelativeTime";
import { cn } from "@/lib/shared/cn";
import type { ConversationSummary } from "@/lib/shared/contact/contact-schema";
import {
  INBOX_CHANGED,
  requestInboxOpen,
  shareInboxList,
  toSnapshot,
  type InboxSnapshot,
} from "@/lib/shared/contact/inbox-events";
import type { StudioShellContent } from "@/lib/shared/content/studio-shell-schema";
import { ROUTES } from "@/lib/shared/routes";

/*
 * The topbar bell (docs/screens/STUDIO_INBOX_BUSINESS.md, §Bell): the number
 * of unread conversations on a badge, and a menu with the newest unread ones.
 * It refreshes after each page change, when the menu opens, when the window
 * regains focus, when the Inbox changes a conversation, and every 20 seconds
 * while the tab is shown. Each fresh list is shared with the Inbox page.
 */

type Copy = StudioShellContent["inbox"]["bell"];
type BotCopy = StudioShellContent["inbox"]["bot"];

const REFRESH_MS = 20_000;
const MAX_BADGE = 9;

/** The icon swap: the old icon tips away while the new one springs in (fades only with reduced motion). */
const ICON_MOTION = {
  full: {
    initial: { opacity: 0, scale: 0.4, rotate: -45 },
    animate: { opacity: 1, scale: 1, rotate: 0 },
    exit: { opacity: 0, scale: 0.4, rotate: 45 },
  },
  reduced: { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } },
} as const;

const ICON_SPRING: Transition = { type: "spring", stiffness: 420, damping: 22, opacity: { duration: 0.15 } };
const BADGE_SPRING: Transition = { type: "spring", stiffness: 520, damping: 26 };

const fill = (text: string, n: number) => text.replace("{n}", String(n));

/** The bell's view of the Inbox, read from the messages API (and shared with the Inbox page); null when it can't be read. */
const loadSnapshot = async (): Promise<InboxSnapshot | null> => {
  const response = await fetch(ROUTES.api.studioMessages, { cache: "no-store" }).catch(() => null);
  const body = (await response?.json().catch(() => null)) as {
    ok: boolean;
    data: { conversations: ConversationSummary[] };
  } | null;
  if (!response?.ok || !body?.ok) return null;
  shareInboxList(body.data.conversations);
  return toSnapshot(body.data.conversations);
};

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

type RowProps = {
  item: ConversationSummary;
  bot: BotCopy;
  /** Set when the Inbox is the current page: the row opens the conversation there instead of navigating. */
  onOpenHere: ((id: string) => void) | null;
};

const Row = ({ item, bot, onOpenHere }: RowProps) => {
  const when = useRelativeTime(item.lastMessageAt);
  const isBot = item.channel === "assistant";
  // A link to the page already shown wouldn't reopen the conversation, so it is opened directly.
  const openHere = (event: MouseEvent) => {
    if (!onOpenHere) return;
    event.preventDefault();
    onOpenHere(item.id);
  };
  return (
    <DropdownMenuItem asChild className="cursor-pointer items-start gap-3 rounded-lg px-2 py-2.5">
      <Link href={`${ROUTES.studio.chat}?open=${item.id}`} onClick={openHere}>
        {isBot ? (
          <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
            <Bot className="size-4.5" />
          </span>
        ) : (
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-linear-to-br from-primary to-aurora-indigo text-[0.6875rem] font-semibold text-primary-foreground">
            {initialsOf(item.name)}
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-baseline justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-sm font-semibold text-foreground">{item.name || bot.visitor}</span>
              {isBot ? (
                <span className="shrink-0 rounded-full bg-primary/10 px-1.5 py-px text-[0.625rem] font-semibold text-primary">
                  {bot.tag}
                </span>
              ) : null}
            </span>
            <time
              dateTime={item.lastMessageAt}
              className="shrink-0 text-[0.6875rem] text-muted-foreground tabular-nums"
            >
              {when}
            </time>
          </span>
          {item.topic ? <span className="truncate text-xs font-medium text-primary">{item.topic}</span> : null}
          <span className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">{item.preview}</span>
        </span>
      </Link>
    </DropdownMenuItem>
  );
};

export const InboxBell = ({ copy, bot, initial }: { copy: Copy; bot: BotCopy; initial: InboxSnapshot }) => {
  const pathname = usePathname();
  const reduceMotion = useReducedMotion();
  const [snapshot, setSnapshot] = useState(initial);
  const [rings, setRings] = useState(0);
  // Set once the count has changed on this page, so nothing animates on load.
  const [counted, setCounted] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const lastCount = useRef(initial.unread);

  /** Takes a fresh snapshot; the bell swings once when the count went up (a new message). */
  const apply = useCallback((next: InboxSnapshot | null) => {
    if (!next) return;
    if (next.unread > lastCount.current) {
      setRings((value) => value + 1);
    }
    if (next.unread !== lastCount.current) {
      setCounted(true);
    }
    lastCount.current = next.unread;
    setSnapshot(next);
  }, []);

  // The swing runs on the wrapper (not by remounting it), so the icon swap inside still animates.
  const [swing, animate] = useAnimate<HTMLSpanElement>();
  useEffect(() => {
    if (rings === 0 || reduceMotion) return;
    void animate(swing.current, { rotate: [0, 16, -14, 9, -5, 0] }, { duration: 0.8, ease: "easeOut" });
  }, [rings, reduceMotion, animate, swing]);

  const refresh = useCallback(() => void loadSnapshot().then(apply), [apply]);

  useEffect(() => {
    void loadSnapshot().then(apply);
  }, [pathname, apply]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const onChange = () => refresh();
    const timer = window.setInterval(onVisible, REFRESH_MS);
    window.addEventListener("focus", onChange);
    window.addEventListener(INBOX_CHANGED, onChange);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onChange);
      window.removeEventListener(INBOX_CHANGED, onChange);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  // preventDefault in the row also stops the menu's own close, so it is closed here.
  const openHere = (id: string) => {
    setMenuOpen(false);
    requestInboxOpen(id);
  };

  const { unread, recent } = snapshot;
  const hasUnread = unread > 0;
  const badge = unread > MAX_BADGE ? `${MAX_BADGE}+` : String(unread);

  return (
    <DropdownMenu
      open={menuOpen}
      onOpenChange={(isOpen) => {
        setMenuOpen(isOpen);
        if (isOpen) refresh();
      }}
    >
      <DropdownMenuTrigger
        aria-label={fill(copy.label, unread)}
        className="relative grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors duration-200 outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 data-[state=open]:bg-muted data-[state=open]:text-foreground"
      >
        <span ref={swing} className="grid origin-top place-items-center">
          {/* Both icons share one grid cell, so the outgoing and incoming ones cross over in place. */}
          <AnimatePresence initial={false}>
            <motion.span
              key={hasUnread ? "ringing" : "quiet"}
              className="col-start-1 row-start-1 grid place-items-center"
              {...(reduceMotion ? ICON_MOTION.reduced : ICON_MOTION.full)}
              transition={ICON_SPRING}
            >
              {hasUnread ? (
                <BellRing aria-hidden className="size-5 text-foreground" />
              ) : (
                <Bell aria-hidden className="size-5" />
              )}
            </motion.span>
          </AnimatePresence>
        </span>
        <AnimatePresence initial={false}>
          {hasUnread ? (
            <motion.span
              key="badge"
              aria-hidden
              className="absolute -top-1.25 -right-1.25 grid h-4 min-w-4 place-items-center overflow-hidden rounded-full bg-primary px-1 text-[0.625rem] leading-none font-semibold text-primary-foreground tabular-nums ring-2 ring-card"
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0 }}
              transition={BADGE_SPRING}
            >
              {/* The number rolls up when the count changes. */}
              <motion.span
                key={badge}
                initial={reduceMotion || !counted ? false : { y: 8, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={BADGE_SPRING}
              >
                {badge}
              </motion.span>
            </motion.span>
          ) : null}
        </AnimatePresence>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" sideOffset={8} className="w-[min(22rem,calc(100vw-2rem))] rounded-xl p-1.5">
        <div className="flex items-center justify-between gap-3 px-2 pt-1.5 pb-2">
          <p className="text-sm font-semibold text-foreground">{copy.title}</p>
          {unread > 0 ? (
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[0.6875rem] font-semibold text-primary tabular-nums">
              {fill(copy.count, unread)}
            </span>
          ) : null}
        </div>
        <DropdownMenuSeparator />
        {recent.length > 0 ? (
          <div className="flex max-h-96 flex-col overflow-y-auto py-1">
            {recent.map((item) => (
              <Row key={item.id} item={item} bot={bot} onOpenHere={pathname === ROUTES.studio.chat ? openHere : null} />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
            <span className="grid size-10 place-items-center rounded-full bg-success/10 text-success">
              <BellCheck aria-hidden className="size-5" />
            </span>
            <p className="text-sm text-muted-foreground">{copy.empty}</p>
          </div>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="cursor-pointer justify-center rounded-lg px-2 py-2 font-medium">
          <Link href={ROUTES.studio.chat} className={cn("text-primary")}>
            {copy.viewAll}
            <ArrowRight aria-hidden />
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
