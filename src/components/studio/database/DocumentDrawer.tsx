"use client";

import { History, Lock, Pencil, Save, Trash2, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/studio/ui/button";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/components/studio/ui/sheet";
import { Textarea } from "@/components/studio/ui/textarea";
import {
  DOCUMENT_API,
  isEditError,
  lockReason,
  type EditableDocument,
  type SavedDocument,
} from "@/lib/shared/database/edit";
import { historyHref } from "@/lib/shared/database/history";
import { fill, formatBytes, topFields, viewToJson, type CollectionPage } from "@/lib/shared/database/view";
import type { StudioShellContent } from "@/lib/shared/content/studio-shell-schema";
import { HISTORY_SLOT, useAtlasNavigation } from "./AtlasNavigation";
import { CopyJson } from "./DocumentList";
import { AtlasLoader } from "./ExplorerSkeleton";
import { Scalar, ValueTree } from "./ValueTree";

/*
 * The document drawer (docs/screens/STUDIO_DATABASE_BUSINESS.md §3, §5): the whole
 * document as a tree, and Edit, which opens the stored document as JSON and saves it back.
 */

type Copy = StudioShellContent["database"];
type Row = CollectionPage["documents"][number];
type ApiReply<T> = { ok: true; data: T } | { ok: false; error: { code: string; detail?: string } };

/** The `_id` as Extended JSON, how the API finds the document. */
export const idKey = (row: Row) => JSON.stringify(viewToJson(row.id));

const errorText = (copy: Copy["edit"], reply: ApiReply<unknown> | null) => {
  if (reply && !reply.ok && isEditError(reply.error.code)) {
    return fill(copy.errors[reply.error.code], { error: reply.error.detail ?? "" });
  }
  return copy.errors.failed;
};

const request = async <T,>(input: string, init?: RequestInit): Promise<ApiReply<T> | null> => {
  const response = await fetch(input, init).catch(() => null);
  return response ? ((await response.json().catch(() => null)) as ApiReply<T> | null) : null;
};

type EditorState =
  { status: "loading" } | { status: "ready"; text: string; stamp: string } | { status: "unavailable"; message: string };

const DocumentEditor = ({
  collection,
  id,
  copy,
  onDone,
}: {
  collection: string;
  id: string;
  copy: Copy["edit"];
  /** With the saved document when it was written; without when cancelled. */
  onDone: (saved?: SavedDocument) => void;
}) => {
  const [state, setState] = useState<EditorState>({ status: "loading" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    const params = new URLSearchParams({ c: collection, id });
    void request<EditableDocument>(`${DOCUMENT_API}?${params.toString()}`).then((reply) => {
      if (current) {
        setState(
          reply?.ok
            ? { status: "ready", text: reply.data.json, stamp: reply.data.stamp }
            : { status: "unavailable", message: errorText(copy, reply) },
        );
      }
    });
    return () => {
      current = false;
    };
  }, [collection, id, copy]);

  const save = async () => {
    if (state.status !== "ready" || saving) {
      return;
    }
    try {
      JSON.parse(state.text);
    } catch (err) {
      setError(fill(copy.errors.json, { error: err instanceof Error ? err.message : "" }));
      return;
    }
    setSaving(true);
    setError(null);
    const reply = await request<SavedDocument>(DOCUMENT_API, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ collection, id, json: state.text, stamp: state.stamp }),
    });
    setSaving(false);
    if (!reply?.ok) {
      setError(errorText(copy, reply));
      return;
    }
    toast.success(copy.saved);
    onDone(reply.data);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      void save();
    }
  };

  if (state.status === "loading") {
    return <AtlasLoader label={copy.loading} className="flex-1" />;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 px-5 py-4">
      {state.status === "ready" ? <p className="text-xs leading-relaxed text-muted-foreground">{copy.hint}</p> : null}
      {error || state.status === "unavailable" ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive"
        >
          <TriangleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
          <span className="break-words">{state.status === "unavailable" ? state.message : error}</span>
        </p>
      ) : null}
      {state.status === "ready" ? (
        <Textarea
          value={state.text}
          onChange={(event) => setState({ ...state, text: event.target.value })}
          onKeyDown={onKeyDown}
          spellCheck={false}
          autoFocus
          aria-label={copy.edit}
          aria-invalid={error ? true : undefined}
          className="[field-sizing:fixed] min-h-80 flex-1 resize-none font-code text-xs leading-relaxed md:text-xs"
        />
      ) : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => onDone()} disabled={saving}>
          {copy.cancel}
        </Button>
        <Button type="button" size="sm" onClick={() => void save()} disabled={saving || state.status !== "ready"}>
          <Save aria-hidden />
          {saving ? copy.saving : copy.save}
        </Button>
      </div>
    </div>
  );
};

/** Asks before deleting, inside the drawer; the server records the document in History so it can be restored. */
const DeleteConfirm = ({
  collection,
  id,
  copy,
  onBusyChange,
  onDone,
}: {
  collection: string;
  id: string;
  copy: Copy["edit"];
  onBusyChange: (busy: boolean) => void;
  /** `deleted`: the document is gone; otherwise the admin cancelled. */
  onDone: (deleted: boolean) => void;
}) => {
  const titleId = useId();
  const textId = useId();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    setDeleting(true);
    onBusyChange(true);
    setError(null);
    const params = new URLSearchParams({ c: collection, id });
    const reply = await request<null>(`${DOCUMENT_API}?${params.toString()}`, { method: "DELETE" });
    setDeleting(false);
    onBusyChange(false);
    if (!reply?.ok) {
      setError(errorText(copy, reply));
      return;
    }
    toast.success(copy.deleted);
    onDone(true);
  };

  return (
    <div
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={textId}
      className="flex flex-col gap-3 border-b border-destructive/20 bg-destructive/5 px-5 py-4 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-destructive/10 text-destructive">
          <Trash2 aria-hidden className="size-4" />
        </span>
        <div className="flex flex-col gap-0.5">
          <p id={titleId} className="text-sm font-semibold">
            {copy.confirmTitle}
          </p>
          <p id={textId} className="text-xs leading-relaxed text-muted-foreground">
            {fill(copy.confirmText, { collection })}
          </p>
        </div>
      </div>
      {error ? (
        <p role="alert" className="flex items-start gap-2 text-xs text-destructive">
          <TriangleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
          {error}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => onDone(false)} disabled={deleting}>
          {copy.cancel}
        </Button>
        <Button
          type="button"
          variant="destructive"
          size="sm"
          onClick={() => void remove()}
          disabled={deleting}
          autoFocus
        >
          <Trash2 aria-hidden />
          {deleting ? copy.deleting : copy.confirm}
        </Button>
      </div>
    </div>
  );
};

/** The whole document on the right: its `_id`, size, Copy JSON and Edit, then the tree or the editor. */
export const DocumentDrawer = ({
  row,
  open,
  editing,
  onOpenChange,
  onEditingChange,
  onSaved,
  onDeleted,
  collection,
  copy,
}: {
  row: Row | null;
  open: boolean;
  editing: boolean;
  onOpenChange: (open: boolean) => void;
  onEditingChange: (editing: boolean) => void;
  /** The document as saved, for the drawer to show (it may have left the filtered list). */
  onSaved: (row: Row) => void;
  /** The document was deleted: close the drawer and refresh. */
  onDeleted: () => void;
  collection: string;
  copy: Copy;
}) => {
  const router = useRouter();
  const { linkClick } = useAtlasNavigation();
  const locked = lockReason(collection);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // Unsaved edits and a running delete don't vanish on a stray Escape or click outside.
  const keepOpen = (event: Event) => {
    if (editing || deleting) {
      event.preventDefault();
    }
  };
  const changeOpen = (next: boolean) => {
    if (!next) {
      setConfirming(false);
    }
    onOpenChange(next);
  };

  return (
    <Sheet open={open && row !== null} onOpenChange={changeOpen}>
      <SheetContent
        showCloseButton={false}
        onEscapeKeyDown={keepOpen}
        onInteractOutside={keepOpen}
        className="w-full gap-0 overflow-y-auto bg-card p-0 sm:max-w-xl"
      >
        {row ? (
          <>
            <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-border bg-card px-5 py-4">
              <div className="flex min-w-0 flex-col gap-1">
                <SheetTitle className="truncate font-code text-sm font-medium">
                  <Scalar value={row.id} copy={copy.documents} compact />
                </SheetTitle>
                <SheetDescription className="text-xs tabular-nums">
                  {fill(copy.explore.size, { size: formatBytes(row.size), n: topFields(row.tree).size })}
                </SheetDescription>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {editing ? null : (
                  <>
                    <CopyJson row={row} copy={copy.documents} />
                    {locked ? null : (
                      <Link
                        href={historyHref({ collection, id: idKey(row) })}
                        onClick={(event) => {
                          linkClick(historyHref({ collection, id: idKey(row) }), HISTORY_SLOT)(event);
                          if (event.defaultPrevented) {
                            changeOpen(false);
                          }
                        }}
                        className={buttonVariants({ variant: "outline", size: "xs" })}
                      >
                        <History aria-hidden />
                        {copy.history.open}
                      </Link>
                    )}
                    {locked ? null : (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => {
                            setConfirming(false);
                            onEditingChange(true);
                          }}
                        >
                          <Pencil aria-hidden />
                          {copy.edit.edit}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          aria-expanded={confirming}
                          onClick={() => setConfirming(true)}
                          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 aria-hidden />
                          {copy.edit.delete}
                        </Button>
                      </>
                    )}
                  </>
                )}
                <SheetClose asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={copy.documents.collapse}
                    disabled={editing || deleting}
                  >
                    <X aria-hidden />
                  </Button>
                </SheetClose>
              </div>
            </div>
            {locked ? (
              <p className="flex items-start gap-2 border-b border-border bg-muted/40 px-5 py-2.5 text-xs text-muted-foreground">
                <Lock aria-hidden className="mt-px size-3.5 shrink-0" />
                <span>
                  <span className="font-medium text-foreground">{copy.edit.locked}.</span>{" "}
                  {copy.edit.lockedReasons[locked]}
                </span>
              </p>
            ) : null}
            {confirming && !editing && !locked ? (
              <DeleteConfirm
                collection={collection}
                id={idKey(row)}
                copy={copy.edit}
                onBusyChange={setDeleting}
                onDone={(deleted) => {
                  setConfirming(false);
                  if (deleted) {
                    onDeleted();
                    router.refresh();
                  }
                }}
              />
            ) : null}
            {editing && !locked ? (
              <DocumentEditor
                collection={collection}
                id={idKey(row)}
                copy={copy.edit}
                onDone={(saved) => {
                  onEditingChange(false);
                  if (saved) {
                    onSaved({ ...row, tree: saved.tree, size: saved.size });
                    router.refresh();
                  }
                }}
              />
            ) : (
              <div className="overflow-x-auto px-5 py-4">
                <ValueTree value={row.tree} copy={copy.documents} />
              </div>
            )}
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
};
