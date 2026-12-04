import { HIDDEN_PLACEHOLDER } from "./edit";
import type { AtlasQuery, FieldInfo } from "./query";

/*
 * Shapes Data Atlas sends from the server to the browser (docs/screens/STUDIO_DATABASE_BUSINESS.md).
 * Values are already typed and secrets already replaced (lib/server/database/explorer.ts).
 */

export type ViewValue =
  | { kind: "string"; value: string }
  | { kind: "number"; value: string }
  | { kind: "boolean"; value: boolean }
  | { kind: "null" }
  | { kind: "objectId"; value: string }
  | { kind: "date"; value: string }
  | { kind: "hidden" }
  | { kind: "other"; value: string }
  | { kind: "array"; items: ViewValue[] }
  | { kind: "object"; entries: [string, ViewValue][] };

export type CollectionSummary = { name: string; count: number; size: number | null };

export type DatabaseOverview =
  | {
      ok: true;
      host: string;
      database: string;
      version: string | null;
      pingMs: number;
      collections: CollectionSummary[];
      documents: number;
      dataSize: number | null;
    }
  | { ok: false };

export type CollectionPage = {
  name: string;
  /** Every document in the collection. */
  total: number;
  /** Documents matching the search and filters (`total` when there are none). */
  matched: number;
  page: number;
  pages: number;
  indexes: string[];
  /** Fields seen in the newest documents, hidden ones left out: what search, filters and sort may use. */
  fields: FieldInfo[];
  /** Top-level fields for the table, `_id` first, then by how often they appear. */
  columns: string[];
  /** The query as the server applied it: unknown fields and unreadable values dropped. */
  query: AtlasQuery;
  documents: {
    id: ViewValue;
    summary: { key: string; value: ViewValue }[];
    /** BSON size in bytes. */
    size: number;
    tree: ViewValue;
  }[];
};

/** Extended JSON (relaxed) for the Copy button: ObjectIds as {"$oid"}, dates as {"$date"}. */
export const viewToJson = (value: ViewValue): unknown => {
  switch (value.kind) {
    case "string":
    case "other":
      return value.value;
    case "number": {
      const number = Number(value.value);
      return Number.isSafeInteger(number) || !Number.isInteger(number) ? number : value.value;
    }
    case "boolean":
      return value.value;
    case "null":
      return null;
    case "objectId":
      return { $oid: value.value };
    case "date":
      return { $date: value.value };
    case "hidden":
      return HIDDEN_PLACEHOLDER;
    case "array":
      return value.items.map(viewToJson);
    case "object":
      return Object.fromEntries(value.entries.map(([key, inner]) => [key, viewToJson(inner)]));
  }
};

const BYTE_UNITS = ["B", "KB", "MB", "GB"] as const;

export const formatBytes = (bytes: number): string => {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < BYTE_UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${unit === 0 ? value : value.toFixed(1)} ${BYTE_UNITS[unit]}`;
};

/** "2026-12-05 10:21:28 UTC": the same on server and browser, so it never mismatches on hydration. */
export const formatUtc = (iso: string): string => `${iso.slice(0, 10)} ${iso.slice(11, 19)} UTC`;

/** "{n} of {total} match" with its values filled in. */
export const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (match, key: string) => String(values[key] ?? match));

/** Top-level fields of a document tree, by name. */
export const topFields = (tree: ViewValue): Map<string, ViewValue> =>
  new Map(tree.kind === "object" ? tree.entries : []);
