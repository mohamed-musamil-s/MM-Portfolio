"use client";

import { ArrowUpRight, History, RotateCcw, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/studio/ui/button";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/components/studio/ui/sheet";
import { cn } from "@/lib/shared/cn";
import {
  HISTORY_ACTIONS,
  RESTORE_API,
  historyHref,
  isRestoreError,
  type HistoryAction,
  type HistoryEntry,
  type HistoryPage,
} from "@/lib/shared/database/history";
import { atlasHref } from "@/lib/shared/database/query";
import { fill, formatUtc, type ViewValue } from "@/lib/shared/database/view";
import type { StudioShellContent } from "@/lib/shared/content/studio-shell-schema";
import { HISTORY_SLOT, useAtlasNavigation } from "./AtlasNavigation";
import { Empty } from "./CollectionExplorer";
import { AtlasLoader } from "./ExplorerSkeleton";
import { Pager } from "./Pager";
import { Scalar, ValueTree } from "./ValueTree";

/*
 * Data Atlas History (docs/screens/STUDIO_DATABASE_BUSINESS.md §5a): every edit, delete
 * and restore made here, newest first, an entry drawer with what changed, and Restore
 * for deleted documents.
 */

type Copy = StudioShellContent["database"];
type ApiReply<T> = { ok: true; data: T } | { ok: false; error: { code: string } };

const NUMBER = new Intl.NumberFormat("en");

const BADGE: Record<HistoryAction, string> = {
  edit: "bg-primary/10 text-primary ring-primary/20",
  delete: "bg-destructive/10 text-destructive ring-destructive/20",
  restore: "bg-success/10 text-success ring-success/20",
};

const ActionBadge = ({ action, copy }: { action: HistoryAction; copy: Copy["history"] }) => (
  <span
    className={cn(
      "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset",
      BADGE[action],
    )}
  >
    {copy.actions[action]}
  </span>
);

/** The rail's History item, above the collections. */
export const HistoryRailLink = ({ active, copy }: { active: boolean; copy: Copy["history"] }) => {
  const { opening, linkClick } = useAtlasNavigation();
  const current = opening ? opening === HISTORY_SLOT : active;
  const href = historyHref();
  return (
    <Link
      href={href}
      onClick={linkClick(href, HISTORY_SLOT)}
      aria-current={current ? "page" : undefined}
      className={cn(
        "flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none",
        current ? "bg-card text-primary shadow-xs ring-1 ring-primary/25" : "text-foreground hover:bg-card/70",
      )}
    >
      <History aria-hidden className="size-4" />
      {copy.open}
    </Link>
  );
};

/** Edits: "3 fields changed"; deletes: "Restored" once restored. */
const entryNote = (entry: HistoryEntry, copy: Copy["history"]) => {
  if (entry.action === "edit") {
    return fill(entry.changes.length === 1 ? copy.fieldsOne : copy.fields, { n: entry.changes.length });
  }
  return entry.restored ? copy.actions.restore : null;
};

const ActionFilter = ({ page, copy }: { page: HistoryPage; copy: Copy["history"] }) => {
  const { navigate } = useAtlasNavigation();
  const options: { value: HistoryAction | null; label: string }[] = [
    { value: null, label: copy.all },
    ...HISTORY_ACTIONS.map((action) => ({ value: action, label: copy.actions[action] })),
  ];
  return (
    <div role="group" aria-label={copy.title} className="flex rounded-lg border border-border bg-muted/40 p-0.5">
      {options.map(({ value, label }) => {
        const pressed = page.query.action === value;
        return (
          <button
            key={label}
            type="button"
            aria-pressed={pressed}
            onClick={() => !pressed && navigate(historyHref({ ...page.query, action: value, page: 1 }), HISTORY_SLOT)}
            className={cn(
              "flex h-7 items-center rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none",
              pressed ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
};

/** An `_id` key as people read it: the hex for an ObjectId, otherwise the JSON. */
const readableId = (key: string) => {
  try {
    const parsed: unknown = JSON.parse(key);
    return typeof parsed === "object" && parsed !== null && "$oid" in parsed && typeof parsed.$oid === "string"
      ? parsed.$oid
      : key;
  } catch {
    return key;
  }
};

/** The chip for History narrowed to one document; ✕ shows every document again. */
const DocumentChip = ({ page, copy }: { page: HistoryPage; copy: Copy }) => {
  const { navigate } = useAtlasNavigation();
  const { collection, id } = page.query;
  if (!collection) {
    return null;
  }
  return (
    <span className="flex max-w-full items-center gap-1 rounded-full border border-primary/25 bg-primary/10 py-0.5 pr-1 pl-2.5 text-xs text-primary">
      <span className="truncate font-code">
        {collection}
        {id ? ` · ${readableId(id)}` : ""}
      </span>
      <button
        type="button"
        aria-label={copy.history.allDocuments}
        title={copy.history.allDocuments}
        onClick={() => navigate(historyHref({ action: page.query.action }), HISTORY_SLOT)}
        className="grid size-5 shrink-0 place-items-center rounded-full hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
      >
        <X aria-hidden className="size-3" />
      </button>
    </span>
  );
};

/** A changed value: nested ones as a tree, "not set" where the field didn't exist. */
const ChangeValue = ({ value, copy }: { value: ViewValue | null; copy: Copy }) => {
  if (!value) {
    return <span className="text-muted-foreground italic">{copy.history.notSet}</span>;
  }
  if (value.kind === "array" && value.items.length > 0) {
    return (
      <ValueTree
        value={{ kind: "object", entries: value.items.map((item, index) => [String(index), item]) }}
        copy={copy.documents}
      />
    );
  }
  return value.kind === "object" && value.entries.length > 0 ? (
    <ValueTree value={value} copy={copy.documents} />
  ) : (
    <span className="font-code text-xs">
      <Scalar value={value} copy={copy.documents} />
    </span>
  );
};

const Changes = ({ entry, copy }: { entry: HistoryEntry; copy: Copy }) => (
  <table className="w-full table-fixed border-collapse text-left text-xs">
    <thead className="text-muted-foreground">
      <tr className="border-b border-border">
        <th scope="col" className="w-1/4 py-2 pr-3 font-medium">
          {copy.history.field}
        </th>
        <th scope="col" className="py-2 pr-3 font-medium">
          {copy.history.before}
        </th>
        <th scope="col" className="py-2 font-medium">
          {copy.history.after}
        </th>
      </tr>
    </thead>
    <tbody>
      {entry.changes.map((change) => (
        <tr key={change.path} className="border-b border-border/60 align-top last:border-b-0">
          <th scope="row" className="py-2 pr-3 font-code font-medium break-all">
            {change.path}
          </th>
          <td className="py-2 pr-3 break-words">
            <span className="block rounded-md bg-destructive/5 px-2 py-1">
              <ChangeValue value={change.before} copy={copy} />
            </span>
          </td>
          <td className="py-2 break-words">
            <span className="block rounded-md bg-success/5 px-2 py-1">
              <ChangeValue value={change.after} copy={copy} />
            </span>
          </td>
        </tr>
      ))}
    </tbody>
  </table>
);

const RestoreBox = ({ entry, copy }: { entry: HistoryEntry; copy: Copy["history"] }) => {
  const router = useRouter();
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (entry.restored) {
    return (
      <p className="flex items-center gap-2 rounded-lg bg-success/10 px-3 py-2 text-xs text-success">
        <RotateCcw aria-hidden className="size-3.5 shrink-0" />
        {fill(copy.restoredOn, { when: formatUtc(entry.restored.at), who: entry.restored.by })}
      </p>
    );
  }

  const restore = async () => {
    setRestoring(true);
    setError(null);
    const response = await fetch(RESTORE_API, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ entry: entry.id }),
    }).catch(() => null);
    const reply = response ? ((await response.json().catch(() => null)) as ApiReply<unknown> | null) : null;
    setRestoring(false);
    if (!reply?.ok) {
      const code = reply && !reply.ok && isRestoreError(reply.error.code) ? reply.error.code : "failed";
      setError(fill(copy.errors[code], { collection: entry.collection }));
      return;
    }
    toast.success(copy.restored);
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-2">
      {error ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive"
        >
          <TriangleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
          <span className="break-words">{error}</span>
        </p>
      ) : null}
      <Button type="button" size="sm" className="self-start" onClick={() => void restore()} disabled={restoring}>
        <RotateCcw aria-hidden />
        {restoring ? copy.restoring : copy.restore}
      </Button>
    </div>
  );
};

/** Where the document lives now: its collection, searched by `_id` when that's an ObjectId. */
const documentHref = (entry: HistoryEntry) =>
  atlasHref(entry.collection, entry.documentId.kind === "objectId" ? { q: entry.documentId.value } : {});

const HistoryDrawer = ({
  entry,
  open,
  onOpenChange,
  copy,
}: {
  entry: HistoryEntry | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  copy: Copy;
}) => {
  const { linkClick } = useAtlasNavigation();
  const reachable = entry && (entry.action !== "delete" || entry.restored);
  return (
    <Sheet open={open && entry !== null} onOpenChange={onOpenChange}>
      <SheetContent showCloseButton={false} className="w-full gap-0 overflow-y-auto bg-card p-0 sm:max-w-xl">
        {entry ? (
          <>
            <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-border bg-card px-5 py-4">
              <div className="flex min-w-0 flex-col gap-1.5">
                <SheetTitle className="flex min-w-0 items-center gap-2 text-sm font-medium">
                  <ActionBadge action={entry.action} copy={copy.history} />
                  <span className="truncate font-code">{entry.collection}</span>
                </SheetTitle>
                <SheetDescription className="flex flex-col gap-0.5 text-xs">
                  <span className="truncate font-code">
                    <Scalar value={entry.documentId} copy={copy.documents} compact />
                  </span>
                  <span className="tabular-nums">
                    {formatUtc(entry.at)} · {fill(copy.history.by, { who: entry.by })}
                  </span>
                </SheetDescription>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {reachable ? (
                  <Link
                    href={documentHref(entry)}
                    onClick={(event) => {
                      linkClick(documentHref(entry), entry.collection)(event);
                      if (event.defaultPrevented) {
                        onOpenChange(false);
                      }
                    }}
                    className={buttonVariants({ variant: "outline", size: "xs" })}
                  >
                    <ArrowUpRight aria-hidden />
                    {copy.history.openDocument}
                  </Link>
                ) : null}
                <SheetClose asChild>
                  <Button variant="ghost" size="icon-sm" aria-label={copy.documents.collapse}>
                    <X aria-hidden />
                  </Button>
                </SheetClose>
              </div>
            </div>
            <div className="flex flex-col gap-4 px-5 py-4">
              {entry.action === "edit" ? <Changes entry={entry} copy={copy} /> : null}
              {entry.action === "delete" ? <RestoreBox key={entry.id} entry={entry} copy={copy.history} /> : null}
              {entry.document ? (
                <section className="flex flex-col gap-2">
                  <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    {copy.history.document}
                  </h3>
                  <div className="overflow-x-auto">
                    <ValueTree value={entry.document} copy={copy.documents} />
                  </div>
                </section>
              ) : null}
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
};

const EntryRow = ({ entry, copy, onOpen }: { entry: HistoryEntry; copy: Copy; onOpen: () => void }) => {
  const note = entryNote(entry, copy.history);
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-left transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none"
      >
        <ActionBadge action={entry.action} copy={copy.history} />
        <span className="flex min-w-0 flex-1 items-baseline gap-2">
          <span className="shrink-0 font-code text-xs font-semibold">{entry.collection}</span>
          <span className="truncate font-code text-xs">
            <Scalar value={entry.documentId} copy={copy.documents} compact />
          </span>
        </span>
        {note ? (
          <span
            className={cn("text-xs", entry.action === "delete" ? "font-medium text-success" : "text-muted-foreground")}
          >
            {note}
          </span>
        ) : null}
        <span className="w-full text-xs text-muted-foreground tabular-nums sm:w-auto">
          {formatUtc(entry.at)} · {fill(copy.history.by, { who: entry.by })}
        </span>
      </button>
    </li>
  );
};

/** The History view in the right box. */
export const HistoryExplorer = ({ page, copy }: { page: HistoryPage; copy: Copy }) => {
  const { pending } = useAtlasNavigation();
  const [openId, setOpenId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // The page's copy, so a restore shows at once after the refresh.
  const entry = page.entries.find((item) => item.id === openId) ?? null;
  const filtered = page.query.action !== null || page.query.collection !== null;

  return (
    <div aria-busy={pending} className="relative flex min-w-0 flex-col">
      <div className="flex flex-col gap-3 border-b border-border px-5 pt-4 pb-4">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-base font-semibold">{copy.history.title}</h2>
          <span className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
            {fill(page.total === 1 ? copy.history.countOne : copy.history.count, { n: NUMBER.format(page.total) })}
          </span>
        </div>
        <p className="text-xs text-muted-foreground">{copy.history.description}</p>
        <div className="flex flex-wrap items-center gap-2">
          <ActionFilter page={page} copy={copy.history} />
          <DocumentChip page={page} copy={copy} />
        </div>
      </div>

      <div>
        {pending ? (
          <AtlasLoader label={copy.explore.loading} />
        ) : page.entries.length === 0 ? (
          <Empty text={filtered ? copy.history.noMatch : copy.history.empty} icon={filtered} />
        ) : (
          <ul className="divide-y divide-border">
            {page.entries.map((item) => (
              <EntryRow
                key={item.id}
                entry={item}
                copy={copy}
                onOpen={() => {
                  setOpenId(item.id);
                  setDrawerOpen(true);
                }}
              />
            ))}
          </ul>
        )}
      </div>

      <Pager
        page={page.page}
        pages={page.pages}
        hrefFor={(target) => historyHref({ ...page.query, page: target })}
        copy={copy.documents}
      />
      <HistoryDrawer entry={entry} open={drawerOpen} onOpenChange={setDrawerOpen} copy={copy} />
    </div>
  );
};
