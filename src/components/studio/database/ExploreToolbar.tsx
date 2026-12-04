"use client";

import { FileJson, ListFilter, Plus, Search, Table2, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/studio/ui/button";
import { Input } from "@/components/studio/ui/input";
import { cn } from "@/lib/shared/cn";
import {
  FILTER_OPS,
  MAX_FILTERS,
  MAX_VALUE,
  OPS_FOR,
  SORTABLE,
  needsValue,
  type AtlasFilter,
  type AtlasQuery,
  type FieldInfo,
  type FieldType,
  type FilterOp,
} from "@/lib/shared/database/query";
import { fill } from "@/lib/shared/database/view";
import type { StudioShellContent } from "@/lib/shared/content/studio-shell-schema";

/*
 * The explorer's toolbar (docs/screens/STUDIO_DATABASE_BUSINESS.md §4): search as you
 * type, "+ Filter" with field / condition / value, sort, the view switch and the chips.
 */

type Copy = StudioShellContent["database"]["explore"];
type Go = (next: Partial<AtlasQuery>) => void;

const SEARCH_PAUSE_MS = 400;
const NEWEST = "";
const OLDEST = "_id:asc";

const SELECT =
  "h-8 min-w-0 rounded-md border border-input bg-transparent px-2 text-xs shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30";

/** Dates read "after" / "before"; everything else "greater than" / "less than". */
export const opLabel = (op: FilterOp, type: FieldType | undefined, copy: Copy) => {
  if (type === "date" && op === "gt") {
    return copy.operators.after;
  }
  if (type === "date" && op === "lt") {
    return copy.operators.before;
  }
  return copy.operators[op];
};

/* ------------------------------------------------------------------ search */

const SearchBox = ({ q, copy, go }: { q: string; copy: Copy; go: Go }) => {
  const [text, setText] = useState(q);
  const [synced, setSynced] = useState(q);
  const [sent, setSent] = useState(q);
  // Follow the address (back button, Clear all) unless it's our own search coming back.
  if (synced !== q) {
    setSynced(q);
    if (q !== sent) {
      setText(q);
      setSent(q);
    }
  }

  const commit = (value: string) => {
    const next = value.trim();
    if (next !== q) {
      setSent(next);
      go({ q: next });
    }
  };

  useEffect(() => {
    if (text.trim() === q) {
      return;
    }
    const timer = window.setTimeout(() => commit(text), SEARCH_PAUSE_MS);
    return () => window.clearTimeout(timer);
    // commit is recreated each render; the pause restarts only when the text changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  return (
    <form
      role="search"
      className="relative min-w-48 flex-1"
      onSubmit={(event) => {
        event.preventDefault();
        commit(text);
      }}
    >
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="search"
        value={text}
        maxLength={MAX_VALUE}
        onChange={(event) => setText(event.target.value)}
        placeholder={copy.search}
        aria-label={copy.search}
        className="h-8 pl-8 text-xs md:text-xs"
      />
    </form>
  );
};

/* ----------------------------------------------------------------- filters */

const ValueInput = ({
  type,
  value,
  onChange,
  copy,
}: {
  type: FieldType;
  value: string;
  onChange: (value: string) => void;
  copy: Copy;
}) => {
  if (type === "boolean") {
    return (
      <select
        aria-label={copy.value}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={SELECT}
      >
        <option value="true">true</option>
        <option value="false">false</option>
      </select>
    );
  }
  return (
    <Input
      type={type === "number" ? "number" : type === "date" ? "date" : "text"}
      step={type === "number" ? "any" : undefined}
      value={value}
      maxLength={MAX_VALUE}
      onChange={(event) => onChange(event.target.value)}
      placeholder={copy.value}
      aria-label={copy.value}
      required
      className="h-8 w-44 text-xs md:text-xs"
    />
  );
};

const FilterBuilder = ({
  fields,
  copy,
  onAdd,
  onCancel,
}: {
  fields: FieldInfo[];
  copy: Copy;
  onAdd: (filter: AtlasFilter) => void;
  onCancel: () => void;
}) => {
  const first = fields[0];
  const [path, setPath] = useState(first?.path ?? "");
  const type = fields.find((field) => field.path === path)?.type ?? "mixed";
  const [op, setOp] = useState<FilterOp>(OPS_FOR[type][0] ?? "exists");
  const [value, setValue] = useState(type === "boolean" ? "true" : "");

  const choose = (next: string) => {
    const nextType = fields.find((field) => field.path === next)?.type ?? "mixed";
    setPath(next);
    setOp(OPS_FOR[nextType][0] ?? "exists");
    setValue(nextType === "boolean" ? "true" : "");
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = value.trim();
    if (!path || (needsValue(op) && !trimmed)) {
      return;
    }
    onAdd({ path, op, value: needsValue(op) ? trimmed : "" });
  };

  return (
    <form
      onSubmit={submit}
      aria-label={copy.addFilter}
      className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-border bg-muted/30 p-2.5 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1"
    >
      <select
        aria-label={copy.field}
        value={path}
        onChange={(event) => choose(event.target.value)}
        className={cn(SELECT, "max-w-56 font-code")}
      >
        {fields.map((field) => (
          <option key={field.path} value={field.path}>
            {field.path}
          </option>
        ))}
      </select>
      <select
        aria-label={copy.operator}
        value={op}
        onChange={(event) => {
          const next = FILTER_OPS.find((option) => option === event.target.value);
          if (next) {
            setOp(next);
          }
        }}
        className={SELECT}
      >
        {OPS_FOR[type].map((option) => (
          <option key={option} value={option}>
            {opLabel(option, type, copy)}
          </option>
        ))}
      </select>
      {needsValue(op) ? <ValueInput type={type} value={value} onChange={setValue} copy={copy} /> : null}
      <div className="ml-auto flex items-center gap-1.5">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          {copy.cancel}
        </Button>
        <Button type="submit" size="sm">
          <Plus aria-hidden />
          {copy.add}
        </Button>
      </div>
    </form>
  );
};

const FilterChips = ({ query, fields, copy, go }: { query: AtlasQuery; fields: FieldInfo[]; copy: Copy; go: Go }) => {
  if (query.filters.length === 0 && !query.q) {
    return null;
  }
  const typeOf = (path: string) => fields.find((field) => field.path === path)?.type;
  return (
    <ul className="flex flex-wrap items-center gap-1.5">
      {query.filters.map((filter, index) => {
        const label = [filter.path, opLabel(filter.op, typeOf(filter.path), copy), filter.value]
          .filter(Boolean)
          .join(" ");
        return (
          <li
            key={`${label}-${index}`}
            className="flex items-center gap-1 rounded-full border border-primary/25 bg-primary/10 py-0.5 pr-1 pl-2.5 text-xs text-primary"
          >
            <span className="font-code">{filter.path}</span>
            <span className="text-primary/70">{opLabel(filter.op, typeOf(filter.path), copy)}</span>
            {filter.value ? <span className="max-w-40 truncate font-medium">{filter.value}</span> : null}
            <button
              type="button"
              aria-label={`${copy.remove}: ${label}`}
              onClick={() => go({ filters: query.filters.filter((_, at) => at !== index) })}
              className="grid size-5 place-items-center rounded-full hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
            >
              <X aria-hidden className="size-3" />
            </button>
          </li>
        );
      })}
      <li>
        <Button type="button" variant="link" size="xs" onClick={() => go({ q: "", filters: [] })}>
          {copy.clear}
        </Button>
      </li>
    </ul>
  );
};

/* ------------------------------------------------------------ sort & view */

const SortSelect = ({ query, fields, copy, go }: { query: AtlasQuery; fields: FieldInfo[]; copy: Copy; go: Go }) => {
  const current = query.sort ? `${query.sort.path}:${query.sort.dir}` : NEWEST;
  const sortable = fields.filter((field) => field.path !== "_id" && SORTABLE.includes(field.type));
  return (
    <select
      aria-label={copy.sort}
      value={current}
      onChange={(event) => {
        const [path, dir] = [
          event.target.value.slice(0, event.target.value.lastIndexOf(":")),
          event.target.value.slice(event.target.value.lastIndexOf(":") + 1),
        ];
        go({ sort: path && (dir === "asc" || dir === "desc") ? { path, dir } : null });
      }}
      className={cn(SELECT, "max-w-52")}
    >
      <option value={NEWEST}>{copy.newest}</option>
      <option value={OLDEST}>{copy.oldest}</option>
      {sortable.flatMap((field) => [
        <option key={`${field.path}:asc`} value={`${field.path}:asc`}>
          {fill(copy.ascending, { field: field.path })}
        </option>,
        <option key={`${field.path}:desc`} value={`${field.path}:desc`}>
          {fill(copy.descending, { field: field.path })}
        </option>,
      ])}
    </select>
  );
};

const ViewSwitch = ({ view, copy, go }: { view: AtlasQuery["view"]; copy: Copy; go: Go }) => {
  const options = [
    { value: "table", label: copy.table, Icon: Table2 },
    { value: "list", label: copy.list, Icon: FileJson },
  ] as const;
  return (
    <div role="group" aria-label={copy.view} className="flex rounded-lg border border-border bg-muted/40 p-0.5">
      {options.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          aria-pressed={view === value}
          onClick={() => view !== value && go({ view: value })}
          className={cn(
            "flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none",
            view === value ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Icon aria-hidden className="size-3.5" />
          <span className="hidden sm:inline">{label}</span>
        </button>
      ))}
    </div>
  );
};

/* ----------------------------------------------------------------- toolbar */

export const ExploreToolbar = ({
  query,
  fields,
  copy,
  go,
}: {
  query: AtlasQuery;
  fields: FieldInfo[];
  copy: Copy;
  go: Go;
}) => {
  const [building, setBuilding] = useState(false);
  const full = query.filters.length >= MAX_FILTERS;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox q={query.q} copy={copy} go={go} />
        <Button
          type="button"
          variant={building ? "secondary" : "outline"}
          size="sm"
          aria-expanded={building}
          disabled={full || fields.length === 0}
          title={full ? copy.limit : undefined}
          onClick={() => setBuilding((shown) => !shown)}
        >
          <ListFilter aria-hidden />
          {copy.filter}
          {query.filters.length > 0 ? (
            <span className="grid size-4 place-items-center rounded-full bg-primary text-[10px] text-primary-foreground tabular-nums">
              {query.filters.length}
            </span>
          ) : null}
        </Button>
        <SortSelect query={query} fields={fields} copy={copy} go={go} />
        <ViewSwitch view={query.view} copy={copy} go={go} />
      </div>
      {building && !full ? (
        <FilterBuilder
          fields={fields}
          copy={copy}
          onCancel={() => setBuilding(false)}
          onAdd={(filter) => {
            setBuilding(false);
            go({ filters: [...query.filters, filter] });
          }}
        />
      ) : null}
      <FilterChips query={query} fields={fields} copy={copy} go={go} />
    </div>
  );
};
