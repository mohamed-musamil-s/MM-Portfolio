"use client";

import { Trash2, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/studio/ui/button";
import { BULK_DELETE_API, type BulkDeleted } from "@/lib/shared/database/bulk";
import { isEditError } from "@/lib/shared/database/edit";
import { fill } from "@/lib/shared/database/view";
import type { StudioShellContent } from "@/lib/shared/content/studio-shell-schema";

/*
 * Bulk delete (docs/screens/STUDIO_DATABASE_BUSINESS.md §5): the bar above the table while
 * rows are ticked, with its own confirm. Each document goes to History on the server.
 */

type Copy = StudioShellContent["database"];
type ApiReply = { ok: true; data: BulkDeleted } | { ok: false; error: { code: string } };

const NUMBER = new Intl.NumberFormat("en");

const doneMessage = (copy: Copy["bulk"], { deleted, skipped }: BulkDeleted) => {
  if (skipped > 0) {
    return fill(copy.partial, { n: NUMBER.format(deleted), skipped: NUMBER.format(skipped) });
  }
  return deleted === 1 ? copy.deletedOne : fill(copy.deleted, { n: NUMBER.format(deleted) });
};

export const BulkDeleteBar = ({
  collection,
  ids,
  copy,
  onClear,
  onDeleted,
}: {
  collection: string;
  /** The ticked documents' `_id`s as Extended JSON. */
  ids: string[];
  copy: Copy;
  onClear: () => void;
  onDeleted: () => void;
}) => {
  const router = useRouter();
  const titleId = useId();
  const textId = useId();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const n = ids.length;
  const count = NUMBER.format(n);

  const remove = async () => {
    setDeleting(true);
    setError(null);
    const response = await fetch(BULK_DELETE_API, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ collection, ids }),
    }).catch(() => null);
    const reply = response ? ((await response.json().catch(() => null)) as ApiReply | null) : null;
    setDeleting(false);
    if (!reply?.ok) {
      const code = reply && !reply.ok && isEditError(reply.error.code) ? reply.error.code : "failed";
      setError(fill(copy.edit.errors[code], { error: "" }));
      return;
    }
    toast.success(doneMessage(copy.bulk, reply.data));
    setConfirming(false);
    onDeleted();
    router.refresh();
  };

  if (!confirming) {
    return (
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-primary/5 px-5 py-2 motion-safe:animate-in motion-safe:fade-in">
        <span className="text-xs font-medium text-primary tabular-nums" aria-live="polite">
          {fill(copy.bulk.selected, { n: count })}
        </span>
        <Button type="button" variant="ghost" size="xs" onClick={onClear}>
          {copy.bulk.clear}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={() => setConfirming(true)}
          className="ml-auto text-destructive hover:bg-destructive/10 hover:text-destructive"
        >
          <Trash2 aria-hidden />
          {copy.bulk.delete}
        </Button>
      </div>
    );
  }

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
            {n === 1 ? copy.bulk.confirmTitleOne : fill(copy.bulk.confirmTitle, { n: count })}
          </p>
          <p id={textId} className="text-xs leading-relaxed text-muted-foreground">
            {fill(copy.bulk.confirmText, { collection })}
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
        <Button type="button" variant="ghost" size="sm" onClick={() => setConfirming(false)} disabled={deleting}>
          {copy.edit.cancel}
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
          {deleting ? copy.bulk.deleting : n === 1 ? copy.bulk.confirmOne : fill(copy.bulk.confirm, { n: count })}
        </Button>
      </div>
    </div>
  );
};
