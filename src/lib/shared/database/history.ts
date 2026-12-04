import { ROUTES } from "@/lib/shared/routes";
import type { ViewValue } from "./view";

/*
 * Data Atlas History (docs/screens/STUDIO_DATABASE_BUSINESS.md §5a): every edit, delete
 * and restore made in Data Atlas, and how the History view lives in the address.
 */

export const HISTORY_ACTIONS = ["edit", "delete", "restore"] as const;
export type HistoryAction = (typeof HISTORY_ACTIONS)[number];

const isAction = (value: unknown): value is HistoryAction =>
  typeof value === "string" && (HISTORY_ACTIONS as readonly string[]).includes(value);

/** One changed field of an edit; null where the field wasn't set. */
export type HistoryChange = { path: string; before: ViewValue | null; after: ViewValue | null };

export type HistoryEntry = {
  id: string;
  action: HistoryAction;
  collection: string;
  documentId: ViewValue;
  /** The `_id` as Extended JSON, for links back to the document. */
  documentKey: string;
  /** ISO time. */
  at: string;
  by: string;
  /** Edits: what changed. */
  changes: HistoryChange[];
  /** Deletes: the document as it was; restores: as it was put back. */
  document: ViewValue | null;
  /** Deletes that have been restored. */
  restored: { at: string; by: string } | null;
};

export type HistoryQuery = {
  action: HistoryAction | null;
  collection: string | null;
  /** A document's `_id` as Extended JSON; with `collection`, narrows to that document. */
  id: string | null;
  page: number;
};

export type HistoryPage = {
  entries: HistoryEntry[];
  total: number;
  page: number;
  pages: number;
  query: HistoryQuery;
};

export const HISTORY_PAGE_SIZE = 20;
const MAX_PARAM = 2000;

type Params = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export const isHistoryTab = (params: Params) => one(params.tab) === "history";

export const parseHistoryQuery = (params: Params): HistoryQuery => {
  const page = Number.parseInt(one(params.page) ?? "1", 10);
  const action = one(params.a);
  const collection = one(params.hc)?.slice(0, 120) || null;
  const id = one(params.hid)?.slice(0, MAX_PARAM) || null;
  return {
    action: isAction(action) ? action : null,
    collection,
    id: collection ? id : null,
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
};

export const historyHref = (query: Partial<HistoryQuery> = {}): string => {
  const params = new URLSearchParams({ tab: "history" });
  if (query.action) {
    params.set("a", query.action);
  }
  if (query.collection) {
    params.set("hc", query.collection);
    if (query.id) {
      params.set("hid", query.id);
    }
  }
  if (query.page && query.page > 1) {
    params.set("page", String(query.page));
  }
  return `${ROUTES.studio.database}?${params.toString()}`;
};

/** Why a restore was refused; each has its own message in the copy. */
export const RESTORE_ERRORS = ["exists", "already", "missing", "locked", "failed"] as const;
export type RestoreError = (typeof RESTORE_ERRORS)[number];

export const isRestoreError = (code: unknown): code is RestoreError =>
  typeof code === "string" && (RESTORE_ERRORS as readonly string[]).includes(code);

export const RESTORE_API = "/api/studio/database/restore";
