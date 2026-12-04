"use client";

import { MessagesSquare, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/studio/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/studio/ui/sheet";
import { cn } from "@/lib/shared/cn";
import type { Conversation, ConversationSummary } from "@/lib/shared/contact/contact-schema";
import { INBOX_OPEN, INBOX_SNAPSHOT, announceInboxChange } from "@/lib/shared/contact/inbox-events";
import { ChatThread } from "./ChatThread";
import { ConversationDetails } from "./ConversationDetails";
import { ConversationList } from "./ConversationList";
import {
  ENTER,
  fill,
  matchesFilter,
  matchesQuery,
  matchesSource,
  type Filter,
  type InboxCopy,
  type Source,
} from "./inbox-kit";

/*
 * Inbox, the studio's chat module (docs/screens/STUDIO_INBOX_BUSINESS.md): every
 * contact-form conversation in a chat workspace. Conversations on the left, the
 * chat in the middle, the visitor's details on the right (xl; a sheet below).
 * Opening an unread one marks it read. Phones: the list, then the chat with a
 * back button.
 */

type InboxProps = {
  copy: InboxCopy;
  title: string;
  description: string;
  initial: ConversationSummary[];
  /** A conversation to open on arrival (from the topbar bell, `?open=<id>`). */
  openId?: string;
};

type Changes = { unread?: boolean; status?: "open" | "archived" };

/** A chat bot conversation has no visitor name: it is shown as `inbox.bot.visitor`. */
const withName = <T extends ConversationSummary>(item: T, copy: InboxCopy): T =>
  item.name ? item : { ...item, name: copy.bot.visitor };

export const Inbox = ({ copy, title, description, initial, openId }: InboxProps) => {
  const [items, setItems] = useState(() => initial.map((item) => withName(item, copy)));
  const [filter, setFilter] = useState<Filter>("all");
  const [source, setSource] = useState<Source>("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Conversation | null>(null);
  const [busy, setBusy] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);

  // The pill counts follow the source filter; the header's unread badge counts every source.
  const counts = useMemo(() => {
    const fromSource = items.filter((item) => matchesSource(item, source));
    return {
      all: fromSource.filter((item) => matchesFilter(item, "all")).length,
      unread: fromSource.filter((item) => matchesFilter(item, "unread")).length,
      archived: fromSource.filter((item) => matchesFilter(item, "archived")).length,
    };
  }, [items, source]);
  const totalUnread = items.filter((item) => matchesFilter(item, "unread")).length;
  const shown = items.filter(
    (item) => matchesSource(item, source) && matchesFilter(item, filter) && matchesQuery(item, query),
  );

  /** Applies a change on the server, updating the list and the open conversation; rolls back on failure. */
  const patch = async (id: string, changes: Changes, quiet = false) => {
    const before = items;
    const openBefore = open;
    setItems((list) => list.map((item) => (item.id === id ? { ...item, ...changes } : item)));
    setOpen((current) => (current?.id === id ? { ...current, ...changes } : current));
    setBusy(true);
    const response = await fetch(`/api/studio/messages/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(changes),
    }).catch(() => null);
    setBusy(false);
    if (!response?.ok) {
      setItems(before);
      setOpen(openBefore);
      toast.error(copy.failed);
      return;
    }
    announceInboxChange();
    if (!quiet) {
      toast.success(copy.updated);
    }
  };

  const openConversation = async (id: string) => {
    const response = await fetch(`/api/studio/messages/${id}`).catch(() => null);
    const body = (await response?.json().catch(() => null)) as { ok: boolean; data: Conversation } | null;
    if (!response?.ok || !body?.ok) {
      toast.error(copy.failed);
      return;
    }
    setOpen(withName(body.data, copy));
    if (body.data.unread) {
      await patch(id, { unread: false }, true);
    }
  };

  // Opened from the bell: show that conversation once, then drop the parameter so a refresh doesn't reopen it.
  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (!openId || opened.current === openId) return;
    opened.current = openId;
    void openConversation(openId);
    window.history.replaceState(null, "", window.location.pathname);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the requested conversation changes only
  }, [openId]);

  // The bell asks to open a conversation while this page is showing.
  useEffect(() => {
    const onOpenRequest = (event: Event) => {
      if (event instanceof CustomEvent && typeof event.detail === "string") void openConversation(event.detail);
    };
    window.addEventListener(INBOX_OPEN, onOpenRequest);
    return () => window.removeEventListener(INBOX_OPEN, onOpenRequest);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- openConversation only reads state through setters and fetch
  }, []);

  // Every fresh list the bell reads replaces ours, so both always agree. The open chat reloads when it got new messages.
  useEffect(() => {
    const onSnapshot = (event: Event) => {
      if (!(event instanceof CustomEvent) || !Array.isArray(event.detail)) return;
      const fresh: ConversationSummary[] = event.detail;
      setItems(fresh.map((item) => withName(item, copy)));
      const current = open && fresh.find((item) => item.id === open.id);
      if (current && current.lastMessageAt !== open.lastMessageAt) {
        void openConversation(current.id);
      }
    };
    window.addEventListener(INBOX_SNAPSHOT, onSnapshot);
    return () => window.removeEventListener(INBOX_SNAPSHOT, onSnapshot);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-subscribes when the open chat changes
  }, [open, copy]);

  const toggleUnread = () => open && void patch(open.id, { unread: !open.unread });
  const toggleArchive = () => open && void patch(open.id, { status: open.status === "archived" ? "open" : "archived" });

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <header className={cn("flex flex-wrap items-end justify-between gap-3", ENTER)}>
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>
        </div>
        {totalUnread > 0 ? (
          <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary tabular-nums">
            {fill(copy.unreadCount, { n: totalUnread })}
          </span>
        ) : null}
      </header>

      <div
        className={cn(
          "grid h-[max(32rem,calc(100svh-13rem))] overflow-hidden rounded-2xl border border-border bg-card shadow-xs lg:grid-cols-[20rem_minmax(0,1fr)]",
          open && "xl:grid-cols-[20rem_minmax(0,1fr)_18rem]",
          ENTER,
        )}
        style={{ animationDelay: "80ms" }}
      >
        {/* Conversations. */}
        <section className={cn("flex min-h-0 flex-col border-border lg:border-r", open && "hidden lg:flex")}>
          <ConversationList
            copy={copy}
            label={title}
            items={items}
            shown={shown}
            counts={counts}
            filter={filter}
            source={source}
            query={query}
            openId={open?.id ?? null}
            onFilter={setFilter}
            onSource={setSource}
            onQuery={setQuery}
            onOpen={(id) => void openConversation(id)}
          />
        </section>

        {/* The chat. */}
        <section className={cn("min-h-0 flex-col", open ? "flex" : "hidden lg:flex")}>
          {open ? (
            <ChatThread
              conversation={open}
              copy={copy}
              busy={busy}
              onBack={() => setOpen(null)}
              onDetails={() => setDetailsOpen(true)}
              onToggleUnread={toggleUnread}
              onToggleArchive={toggleArchive}
            />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-muted/40 p-8 text-center text-muted-foreground">
              <span className="grid size-14 place-items-center rounded-2xl bg-linear-to-br from-primary to-aurora-indigo text-primary-foreground shadow-sm">
                <MessagesSquare aria-hidden className="size-6" />
              </span>
              <p className="max-w-xs text-sm">{copy.selectPrompt}</p>
            </div>
          )}
        </section>

        {/* Details: a rail on xl. */}
        {open ? (
          <aside
            aria-label={copy.details.title}
            className="hidden min-h-0 overflow-y-auto border-l border-border xl:block"
          >
            <h2 className="border-b border-border px-5 py-4 text-sm font-semibold">{copy.details.title}</h2>
            <ConversationDetails
              conversation={open}
              copy={copy}
              busy={busy}
              onToggleUnread={toggleUnread}
              onToggleArchive={toggleArchive}
            />
          </aside>
        ) : null}
      </div>

      {/* Details: a sheet below xl. */}
      <Sheet open={detailsOpen && open !== null} onOpenChange={setDetailsOpen}>
        <SheetContent showCloseButton={false} className="gap-0 overflow-y-auto bg-card p-0">
          <div className="flex items-center justify-between border-b border-border px-5 py-3">
            <SheetTitle className="text-sm font-semibold">{copy.details.title}</SheetTitle>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setDetailsOpen(false)}
              aria-label={copy.details.close}
            >
              <X aria-hidden />
            </Button>
          </div>
          <SheetDescription className="sr-only">{open?.name}</SheetDescription>
          {open ? (
            <ConversationDetails
              conversation={open}
              copy={copy}
              busy={busy}
              onToggleUnread={toggleUnread}
              onToggleArchive={toggleArchive}
            />
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
};
