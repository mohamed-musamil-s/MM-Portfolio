"use client";

import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/shared/cn";
import { formatUtc, type ViewValue } from "@/lib/shared/database/view";
import type { StudioShellContent } from "@/lib/shared/content/studio-shell-schema";

/*
 * A document's values as a foldable tree (docs/screens/STUDIO_DATABASE_BUSINESS.md §3):
 * strings, numbers, booleans, null, ObjectIds and dates each in their own tone; objects
 * and arrays fold; long strings clip with Show more.
 */

type Copy = StudioShellContent["database"]["documents"];

const CLIP_AT = 240;
/** "1 key" / "3 keys": the singular copy for exactly one. */
const count = (n: number, one: string, many: string) => (n === 1 ? one : many).replace("{n}", String(n));

const LongString = ({ value, copy }: { value: string; copy: Copy }) => {
  const [open, setOpen] = useState(false);
  const clipped = value.length > CLIP_AT && !open;
  return (
    <span className="break-all whitespace-pre-wrap text-success">
      &quot;{clipped ? `${value.slice(0, CLIP_AT)}…` : value}&quot;
      {value.length > CLIP_AT ? (
        <button
          type="button"
          onClick={() => setOpen((shown) => !shown)}
          className="ml-2 rounded font-sans text-[11px] font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
        >
          {open ? copy.showLess : copy.showMore}
        </button>
      ) : null}
    </span>
  );
};

/** `compact`: one line, for the document row's summary (no Show more). */
export const Scalar = ({ value, copy, compact = false }: { value: ViewValue; copy: Copy; compact?: boolean }) => {
  switch (value.kind) {
    case "string":
      return compact ? (
        <span className="text-success">&quot;{value.value}&quot;</span>
      ) : (
        <LongString value={value.value} copy={copy} />
      );
    case "number":
      return <span className="text-chart-1">{value.value}</span>;
    case "boolean":
      return <span className="text-warning">{String(value.value)}</span>;
    case "null":
      return <span className="text-muted-foreground italic">null</span>;
    case "objectId":
      return <span className="text-chart-2">ObjectId(&quot;{value.value}&quot;)</span>;
    case "date":
      return (
        <time dateTime={value.value} title={value.value} className="text-chart-2">
          {formatUtc(value.value)}
        </time>
      );
    case "hidden":
      return (
        <span className="rounded bg-muted px-1.5 py-0.5 font-sans text-[11px] font-medium text-muted-foreground">
          {copy.hidden}
        </span>
      );
    case "other":
      return <span className="text-muted-foreground">{value.value}</span>;
    case "array":
      return <span className="text-muted-foreground">[{count(value.items.length, copy.itemsOne, copy.items)}]</span>;
    case "object":
      return (
        <span className="text-muted-foreground">{`{${count(value.entries.length, copy.keysOne, copy.keys)}}`}</span>
      );
  }
};

const isBranch = (value: ViewValue): value is Extract<ViewValue, { kind: "array" | "object" }> =>
  (value.kind === "array" && value.items.length > 0) || (value.kind === "object" && value.entries.length > 0);

const Node = ({ label, value, copy, depth }: { label: string; value: ViewValue; copy: Copy; depth: number }) => {
  const [open, setOpen] = useState(depth < 1);
  if (!isBranch(value)) {
    return (
      <li className="flex gap-2 py-0.5 pl-5">
        <span className="shrink-0 text-foreground/80">{label}:</span>
        <Scalar value={value} copy={copy} />
      </li>
    );
  }
  const children: [string, ViewValue][] =
    value.kind === "array" ? value.items.map((item, index) => [String(index), item]) : value.entries;
  return (
    <li className="py-0.5">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((shown) => !shown)}
        className="flex items-center gap-1 rounded text-left focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
      >
        <ChevronRight
          aria-hidden
          className={cn("size-4 text-muted-foreground transition-transform", open && "rotate-90")}
        />
        <span className="text-foreground/80">{label}:</span>
        {open ? null : <Scalar value={value} copy={copy} />}
      </button>
      {open ? (
        <ul className="ml-2 border-l border-border pl-2">
          {children.map(([key, inner]) => (
            <Node key={key} label={key} value={inner} copy={copy} depth={depth + 1} />
          ))}
        </ul>
      ) : null}
    </li>
  );
};

/** The whole document: its top-level fields, open; nested objects fold. */
export const ValueTree = ({ value, copy }: { value: ViewValue; copy: Copy }) =>
  value.kind === "object" ? (
    <ul className="font-code text-xs leading-relaxed">
      {value.entries.map(([key, inner]) => (
        <Node key={key} label={key} value={inner} copy={copy} depth={1} />
      ))}
    </ul>
  ) : (
    <Scalar value={value} copy={copy} />
  );
