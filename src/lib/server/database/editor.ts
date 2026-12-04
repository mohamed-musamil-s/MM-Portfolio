import "server-only";
import { createHash } from "node:crypto";
import { BSON, type Db, type Document } from "mongodb";
import { getDb } from "../db/mongodb";
import { getLogger } from "../logger";
import {
  HIDDEN_PLACEHOLDER,
  lockReason,
  type EditError,
  type EditableDocument,
  type SavedDocument,
} from "@/lib/shared/database/edit";
import type { BulkDeleted } from "@/lib/shared/database/bulk";
import { canonical, isPlainObject, mask } from "./bson";
import { HIDDEN_KEY, listCollectionNames, toView } from "./explorer";
import { recordHistory } from "./history";

/*
 * Data Atlas editing (docs/screens/STUDIO_DATABASE_BUSINESS.md §5): one document at a
 * time, as Extended JSON. Read-only collections are refused, hidden values never leave
 * the server and can't be changed, and a save fails if the document changed meanwhile.
 */

const log = getLogger("db");

export type EditResult<T> = { ok: true; value: T } | { ok: false; error: EditError; detail?: string };

const refuse = (error: EditError, detail?: string): EditResult<never> => ({ ok: false, error, detail });

class HiddenFieldChanged extends Error {}

/**
 * The edited document with the stored hidden values put back. Every hidden field must
 * still read the placeholder, where it was; a new hidden-looking field is refused.
 */
const restoreHidden = (next: unknown, before: unknown): unknown => {
  if (Array.isArray(next)) {
    return next.map((item, index) => restoreHidden(item, Array.isArray(before) ? before[index] : undefined));
  }
  if (!isPlainObject(next)) {
    return next;
  }
  const prior = isPlainObject(before) ? before : {};
  for (const key of Object.keys(prior)) {
    if (HIDDEN_KEY.test(key) && next[key] !== HIDDEN_PLACEHOLDER) {
      throw new HiddenFieldChanged();
    }
  }
  return Object.fromEntries(
    Object.entries(next).map(([key, inner]) => {
      if (!HIDDEN_KEY.test(key)) {
        return [key, restoreHidden(inner, prior[key])];
      }
      if (inner !== HIDDEN_PLACEHOLDER || !Object.hasOwn(prior, key)) {
        throw new HiddenFieldChanged();
      }
      return [key, prior[key]];
    }),
  );
};

const stampOf = (document: Document) => createHash("sha256").update(canonical(document)).digest("hex");

const parseJson = (text: string): EditResult<unknown> => {
  try {
    return { ok: true, value: BSON.EJSON.parse(text, { relaxed: false }) };
  } catch (err) {
    return refuse("json", err instanceof Error ? err.message : String(err));
  }
};

type Target = { collection: string; id: string };

/** The database, when the collection exists and may be edited. */
const editableCollection = async (collection: string): Promise<EditResult<Db>> => {
  if (lockReason(collection)) {
    return refuse("locked");
  }
  const db = await getDb();
  return (await listCollectionNames(db)).includes(collection) ? { ok: true, value: db } : refuse("missing");
};

/** The collection (when it exists and may be edited) and the stored document. */
const findTarget = async ({ collection, id }: Target): Promise<EditResult<{ document: Document }>> => {
  const editable = await editableCollection(collection);
  if (!editable.ok) {
    return editable;
  }
  const parsedId = parseJson(id);
  if (!parsedId.ok) {
    return refuse("missing");
  }
  const db = editable.value;
  const document = await db.collection(collection).findOne({ _id: parsedId.value as Document["_id"] });
  return document ? { ok: true, value: { document } } : refuse("missing");
};

/** The stored document as editor text (readable Extended JSON, hidden values masked) and its stamp. */
export const loadForEdit = async (target: Target): Promise<EditResult<EditableDocument>> => {
  const found = await findTarget(target);
  if (!found.ok) {
    return found;
  }
  const { document } = found.value;
  return {
    ok: true,
    value: {
      json: BSON.EJSON.stringify(mask(document), undefined, 2, { relaxed: true }),
      stamp: stampOf(document),
    },
  };
};

/** Replaces the document with the edited text, after every check in the spec (§5). */
export const saveEdit = async (
  target: Target & { json: string; stamp: string },
  by: string,
): Promise<EditResult<SavedDocument>> => {
  const parsed = parseJson(target.json);
  if (!parsed.ok) {
    return parsed;
  }
  if (!isPlainObject(parsed.value)) {
    return refuse("object");
  }
  const found = await findTarget(target);
  if (!found.ok) {
    return found;
  }
  const { document } = found.value;
  if (stampOf(document) !== target.stamp) {
    return refuse("conflict");
  }
  if (!("_id" in parsed.value) || canonical(parsed.value._id) !== canonical(document._id)) {
    return refuse("id");
  }

  let next: Document;
  try {
    next = restoreHidden(parsed.value, document) as Document;
  } catch (err) {
    if (err instanceof HiddenFieldChanged) {
      return refuse("hidden");
    }
    throw err;
  }

  const db = await getDb();
  const result = await db.collection(target.collection).replaceOne({ _id: document._id }, next);
  if (result.matchedCount === 0) {
    return refuse("missing");
  }
  await recordHistory(db, { action: "edit", collection: target.collection, before: document, after: next, by });
  log.info({ collection: target.collection, id: canonical(document._id), by }, "data atlas: document edited");
  return {
    ok: true,
    value: {
      json: BSON.EJSON.stringify(mask(next), undefined, 2, { relaxed: true }),
      stamp: stampOf(next),
      tree: toView(next),
      size: BSON.calculateObjectSize(next),
    },
  };
};

/** Removes a document, after recording it in History (§5a) so it can be restored. */
export const deleteDocument = async (target: Target, by: string): Promise<EditResult<null>> => {
  const found = await findTarget(target);
  if (!found.ok) {
    return found;
  }
  const { document } = found.value;
  const db = await getDb();
  const entry = await recordHistory(db, {
    action: "delete",
    collection: target.collection,
    before: document,
    after: null,
    by,
  });
  const result = await db.collection(target.collection).deleteOne({ _id: document._id });
  if (result.deletedCount === 0) {
    // Gone already: the entry would offer a restore of something nobody deleted here.
    await entry.discard();
    return refuse("missing");
  }
  log.info({ collection: target.collection, id: canonical(document._id), by }, "data atlas: document deleted");
  return { ok: true, value: null };
};

/**
 * Removes several documents of one collection (§5, bulk delete). Each is recorded in History
 * as its own delete, so each can be restored on its own; ids matching nothing are skipped.
 */
export const deleteDocuments = async (
  { collection, ids }: { collection: string; ids: string[] },
  by: string,
): Promise<EditResult<BulkDeleted>> => {
  const editable = await editableCollection(collection);
  if (!editable.ok) {
    return editable;
  }
  const db = editable.value;
  const parsed = ids.map(parseJson).flatMap((id) => (id.ok ? [id.value] : []));
  const documents = await db
    .collection(collection)
    .find({ _id: { $in: parsed as Document["_id"][] } })
    .toArray();

  let deleted = 0;
  for (const document of documents) {
    const entry = await recordHistory(db, { action: "delete", collection, before: document, after: null, by });
    const result = await db.collection(collection).deleteOne({ _id: document._id });
    if (result.deletedCount === 0) {
      await entry.discard();
    } else {
      deleted += 1;
    }
  }
  log.info({ collection, deleted, requested: ids.length, by }, "data atlas: documents deleted");
  return { ok: true, value: { deleted, skipped: ids.length - deleted } };
};
