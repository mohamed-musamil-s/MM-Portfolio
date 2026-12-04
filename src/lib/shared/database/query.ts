import { ROUTES } from "@/lib/shared/routes";

/*
 * Data Atlas search, filters, sort and view, and how they live in the address
 * (docs/screens/STUDIO_DATABASE_BUSINESS.md §4). Shared: the server reads the query
 * from the address, the browser writes it back.
 */

export const FILTER_OPS = ["eq", "ne", "contains", "gt", "lt", "exists", "missing"] as const;
export type FilterOp = (typeof FILTER_OPS)[number];

export type FieldType = "string" | "number" | "boolean" | "date" | "objectId" | "object" | "array" | "mixed";
export type FieldInfo = { path: string; type: FieldType };

export type AtlasFilter = { path: string; op: FilterOp; value: string };
export type AtlasSort = { path: string; dir: "asc" | "desc" };
export type AtlasView = "table" | "list";

export type AtlasQuery = {
  q: string;
  filters: AtlasFilter[];
  /** null: newest first (`_id` descending). */
  sort: AtlasSort | null;
  view: AtlasView;
  page: number;
};

export const MAX_FILTERS = 5;
export const MAX_VALUE = 200;

export const EMPTY_QUERY: AtlasQuery = { q: "", filters: [], sort: null, view: "table", page: 1 };

/** Conditions a field of this type offers, in menu order. */
export const OPS_FOR: Record<FieldType, readonly FilterOp[]> = {
  string: ["eq", "ne", "contains", "exists", "missing"],
  number: ["eq", "ne", "gt", "lt", "exists", "missing"],
  date: ["eq", "ne", "gt", "lt", "exists", "missing"],
  boolean: ["eq", "ne", "exists", "missing"],
  objectId: ["eq", "ne", "exists", "missing"],
  object: ["exists", "missing"],
  array: ["exists", "missing"],
  mixed: ["eq", "ne", "contains", "exists", "missing"],
};

/** Conditions that need no value. */
export const needsValue = (op: FilterOp) => op !== "exists" && op !== "missing";

/** Types a sort makes sense for. */
export const SORTABLE: readonly FieldType[] = ["string", "number", "date", "boolean", "objectId"];

const isOp = (value: string): value is FilterOp => (FILTER_OPS as readonly string[]).includes(value);

type Params = Record<string, string | string[] | undefined>;

const all = (value: string | string[] | undefined): string[] =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];
const one = (value: string | string[] | undefined) => all(value)[0];

/** `path:op:value`; the value may itself hold colons (a time). */
const parseFilter = (raw: string): AtlasFilter | null => {
  const [path, op, ...rest] = raw.split(":");
  if (!path || !op || !isOp(op)) {
    return null;
  }
  return { path, op, value: rest.join(":").slice(0, MAX_VALUE) };
};

const parseSort = (raw: string | undefined): AtlasSort | null => {
  if (!raw) {
    return null;
  }
  const split = raw.lastIndexOf(":");
  const path = split > 0 ? raw.slice(0, split) : "";
  const dir = raw.slice(split + 1);
  return path && (dir === "asc" || dir === "desc") ? { path, dir } : null;
};

/** The query as the address gives it; the server still checks every field. */
export const parseAtlasQuery = (params: Params): AtlasQuery => {
  const page = Number.parseInt(one(params.page) ?? "1", 10);
  return {
    q: (one(params.q) ?? "").trim().slice(0, MAX_VALUE),
    filters: all(params.f)
      .map(parseFilter)
      .filter((filter): filter is AtlasFilter => filter !== null)
      .slice(0, MAX_FILTERS),
    sort: parseSort(one(params.sort)),
    view: one(params.view) === "list" ? "list" : "table",
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
};

/** The address for a collection and query; defaults are left out so links stay short. */
export const atlasHref = (collection: string, query: Partial<AtlasQuery> = {}): string => {
  const params = new URLSearchParams({ c: collection });
  if (query.view === "list") {
    params.set("view", "list");
  }
  if (query.q) {
    params.set("q", query.q);
  }
  for (const filter of query.filters ?? []) {
    params.append("f", `${filter.path}:${filter.op}:${filter.value}`);
  }
  if (query.sort) {
    params.set("sort", `${query.sort.path}:${query.sort.dir}`);
  }
  if (query.page && query.page > 1) {
    params.set("page", String(query.page));
  }
  return `${ROUTES.studio.database}?${params.toString()}`;
};
