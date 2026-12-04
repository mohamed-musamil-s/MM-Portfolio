import "server-only";
import { BSON, MongoServerError, ObjectId, type Db, type Document, type Filter } from "mongodb";
import { atlasHistoryCollection, type AtlasHistoryDocument } from "../db/collections";
import { getDb } from "../db/mongodb";
import { getLogger } from "../logger";
import { lockReason } from "@/lib/shared/database/edit";
import {
  HISTORY_PAGE_SIZE,
  type HistoryChange,
  type HistoryEntry,
  type HistoryPage,
  type HistoryQuery,
  type RestoreError,
} from "@/lib/shared/database/history";
import { viewToJson } from "@/lib/shared/database/view";
import { canonical, isPlainObject } from "./bson";
import { toView } from "./explorer";

/*
 * Data Atlas History (docs/screens/STUDIO_DATABASE_BUSINESS.md §5a): every edit, delete and
 * restore made in Data Atlas is recorded in full, and a deleted document can be put back once.
 */

const log = getLogger("db");
const DUPLICATE_KEY = 11000;
/** Most changed fields listed for one edit. */
const MAX_CHANGES = 200;

type HistoryRecord = Pick<AtlasHistoryDocument, "action" | "collection" | "before" | "after" | "by">;

/** Writes one entry; `discard` takes it back when the change it records didn't happen. */
export const recordHistory = async (db: Db, record: HistoryRecord) => {
  const document = record.before ?? record.after;
  const { insertedId } = await atlasHistoryCollection(db).insertOne({
    ...record,
    documentId: document?._id,
    at: new Date(),
  });
  return {
    id: insertedId,
    discard: async () => {
      await atlasHistoryCollection(db).deleteOne({ _id: insertedId });
    },
  };
};

/** Every changed field by path; sub-documents are compared field by field, anything else as a whole. */
const diff = (before: unknown, after: unknown, path = "", key = ""): HistoryChange[] => {
  if (isPlainObject(before) && isPlainObject(after)) {
    const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
    return keys.flatMap((name) => {
      const inner = path ? `${path}.${name}` : name;
      if (!Object.hasOwn(before, name)) {
        return [{ path: inner, before: null, after: toView(after[name], name) }];
      }
      if (!Object.hasOwn(after, name)) {
        return [{ path: inner, before: toView(before[name], name), after: null }];
      }
      return diff(before[name], after[name], inner, name);
    });
  }
  return canonical(before) === canonical(after)
    ? []
    : [{ path, before: toView(before, key), after: toView(after, key) }];
};

/** The `_id` as the drawer writes it (`JSON.stringify(viewToJson(id))`), for links and filters. */
const keyOf = (id: unknown) => JSON.stringify(viewToJson(toView(id)));

const toEntry = (document: AtlasHistoryDocument & { _id: ObjectId }): HistoryEntry => ({
  id: document._id.toHexString(),
  action: document.action,
  collection: document.collection,
  documentId: toView(document.documentId),
  documentKey: keyOf(document.documentId),
  at: document.at.toISOString(),
  by: document.by,
  changes: document.action === "edit" ? diff(document.before, document.after).slice(0, MAX_CHANGES) : [],
  document:
    document.action === "delete"
      ? toView(document.before)
      : document.action === "restore"
        ? toView(document.after)
        : null,
  restored:
    document.restoredAt && document.restoredBy
      ? { at: document.restoredAt.toISOString(), by: document.restoredBy }
      : null,
});

const parseId = (text: string): { ok: true; value: unknown } | { ok: false } => {
  try {
    return { ok: true, value: BSON.EJSON.parse(text, { relaxed: false }) };
  } catch {
    return { ok: false };
  }
};

/** One page of History, newest first, narrowed by action and document. */
export const getHistoryPage = async (query: HistoryQuery): Promise<HistoryPage> => {
  const filter: Filter<AtlasHistoryDocument> = {};
  if (query.action) {
    filter.action = query.action;
  }
  if (query.collection) {
    filter.collection = query.collection;
    if (query.id) {
      const id = parseId(query.id);
      if (!id.ok) {
        return { entries: [], total: 0, page: 1, pages: 1, query };
      }
      filter.documentId = id.value;
    }
  }
  const history = atlasHistoryCollection(await getDb());
  const total = await history.countDocuments(filter, { maxTimeMS: 5000 });
  const pages = Math.max(1, Math.ceil(total / HISTORY_PAGE_SIZE));
  const page = Math.min(query.page, pages);
  const documents = await history
    .find(filter, { maxTimeMS: 5000 })
    .sort({ at: -1, _id: -1 })
    .skip((page - 1) * HISTORY_PAGE_SIZE)
    .limit(HISTORY_PAGE_SIZE)
    .toArray();
  return {
    entries: documents.map((document) => toEntry(document as AtlasHistoryDocument & { _id: ObjectId })),
    total,
    page,
    pages,
    query: { ...query, page },
  };
};

export type RestoreResult = { ok: true; collection: string } | { ok: false; error: RestoreError; collection?: string };

/**
 * Puts a deleted document back exactly as it was. The delete is marked first, so two
 * restores at once can't both insert; the mark is taken back when the insert fails.
 */
export const restoreDeleted = async (entryId: string, by: string): Promise<RestoreResult> => {
  if (!ObjectId.isValid(entryId)) {
    return { ok: false, error: "missing" };
  }
  const _id = new ObjectId(entryId);
  const db = await getDb();
  const history = atlasHistoryCollection(db);
  const entry = await history.findOne({ _id, action: "delete" });
  if (!entry?.before) {
    return { ok: false, error: "missing" };
  }
  const { collection } = entry;
  if (entry.restoredAt) {
    return { ok: false, error: "already", collection };
  }
  if (lockReason(collection)) {
    return { ok: false, error: "locked", collection };
  }

  const restoredAt = new Date();
  const marked = await history.updateOne(
    { _id, restoredAt: { $exists: false } },
    { $set: { restoredAt, restoredBy: by } },
  );
  if (marked.modifiedCount === 0) {
    return { ok: false, error: "already", collection };
  }
  const unmark = () => history.updateOne({ _id }, { $unset: { restoredAt: "", restoredBy: "" } });

  try {
    await db.collection(collection).insertOne(entry.before as Document);
  } catch (err) {
    await unmark();
    if (err instanceof MongoServerError && err.code === DUPLICATE_KEY) {
      return { ok: false, error: "exists", collection };
    }
    throw err;
  }
  await recordHistory(db, { action: "restore", collection, before: null, after: entry.before, by });
  log.info({ collection, id: canonical(entry.documentId), by }, "data atlas: document restored");
  return { ok: true, collection };
};
