"use client";

import { Check, ChevronDown, Copy as CopyIcon, Pencil } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/studio/ui/button";
import { cn } from "@/lib/shared/cn";
import { formatBytes, viewToJson, type CollectionPage } from "@/lib/shared/database/view";
import type { StudioShellContent } from "@/lib/shared/content/studio-shell-schema";
import { Scalar, ValueTree } from "./ValueTree";

type Copy = StudioShellContent["database"]["documents"];
type Row = CollectionPage["documents"][number];

const COPIED_MS = 1600;

export const CopyJson = ({ row, copy }: { row: Row; copy: Copy }) => {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="xs"
      onClick={async () => {
        await navigator.clipboard.writeText(JSON.stringify(viewToJson(row.tree), null, 2));
        setCopied(true);
        window.setTimeout(() => setCopied(false), COPIED_MS);
      }}
    >
      {copied ? <Check aria-hidden /> : <CopyIcon aria-hidden />}
      <span aria-live="polite">{copied ? copy.copied : copy.copy}</span>
    </Button>
  );
};

type Edit = {
  /** null: the collection is read-only. */
  editLabel: string | null;
  onEdit: (row: Row) => void;
};

const DocumentRow = ({ row, copy, editLabel, onEdit }: { row: Row; copy: Copy } & Edit) => {
  const [open, setOpen] = useState(false);
  return (
    <li className="rounded-xl border border-border bg-background/60">
      <button
        type="button"
        aria-expanded={open}
        aria-label={open ? copy.collapse : copy.expand}
        onClick={() => setOpen((shown) => !shown)}
        className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
      >
        <ChevronDown
          aria-hidden
          className={cn("size-4 shrink-0 text-muted-foreground transition-transform", !open && "-rotate-90")}
        />
        <span className="min-w-0 truncate font-code text-xs">
          <Scalar value={row.id} copy={copy} compact />
        </span>
        <span className="hidden min-w-0 flex-1 items-center gap-3 overflow-hidden text-xs whitespace-nowrap text-muted-foreground sm:flex">
          {row.summary.map(({ key, value }) => (
            <span key={key} className="min-w-0 truncate font-code">
              {key}: <Scalar value={value} copy={copy} compact />
            </span>
          ))}
        </span>
        <span className="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums">{formatBytes(row.size)}</span>
      </button>
      {open ? (
        <div className="flex flex-col gap-3 border-t border-border px-4 py-3">
          <div className="flex justify-end gap-2">
            <CopyJson row={row} copy={copy} />
            {editLabel ? (
              <Button type="button" variant="outline" size="xs" onClick={() => onEdit(row)}>
                <Pencil aria-hidden />
                {editLabel}
              </Button>
            ) : null}
          </div>
          <div className="overflow-x-auto">
            <ValueTree value={row.tree} copy={copy} />
          </div>
        </div>
      ) : null}
    </li>
  );
};

export const DocumentList = ({ rows, copy, editLabel, onEdit }: { rows: Row[]; copy: Copy } & Edit) => (
  <ul className="flex flex-col gap-2">
    {rows.map((row, index) => (
      <DocumentRow
        key={`${JSON.stringify(viewToJson(row.id))}-${index}`}
        row={row}
        copy={copy}
        editLabel={editLabel}
        onEdit={onEdit}
      />
    ))}
  </ul>
);
