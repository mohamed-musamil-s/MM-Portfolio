import "server-only";
import { BSON, ObjectId, type Db, type Document } from "mongodb";
import { COLLECTIONS } from "../db/collections";
import { getDb } from "../db/mongodb";
import { env } from "../env";
import { getLogger } from "../logger";
import {
  OPS_FOR,
  SORTABLE,
  needsValue,
  type AtlasFilter,
  type AtlasQuery,
  type AtlasSort,
  type FieldInfo,
  type FieldType,
} from "@/lib/shared/database/query";
import type { CollectionPage, CollectionSummary, DatabaseOverview, ViewValue } from "@/lib/shared/database/view";

/*
 * Data Atlas, the studio's read-only database viewer (docs/screens/STUDIO_DATABASE_BUSINESS.md).
 * Reads this deployment's own database. Secret values are replaced here, on the server, so
 * they never reach the browser.
 */

const log = getLogger("db");

export const PAGE_SIZE = 20;
const STRING_LIMIT = 4000;
/** Keys whose values are never shown (case ignored): …hash, …token, …secret, …password, accessCode. */
export const HIDDEN_KEY = /(?:hash|token|secret|password)$|^accesscode$/i;
const SUMMARY_KEYS = [
  "version",
  "email",
  "name",
  "status",
  "slug",
  "visitor",
  "enabled",
  "updatedAt",
  "lastMessageAt",
  "createdAt",
  "savedAt",
  "expiresAt",
];
const SUMMARY_COUNT = 2;

/** The cluster host from the connection string: no user, password, path or options. */
const clusterHost = (uri: string): string => {
  const afterScheme = uri.replace(/^[a-z+]+:\/\//i, "");
  const afterCredentials = afterScheme.includes("@")
    ? afterScheme.slice(afterScheme.lastIndexOf("@") + 1)
    : afterScheme;
  return afterCredentials.split(/[/?]/)[0] ?? "";
};

const bsonType = (value: object): string | undefined =>
  "_bsontype" in value && typeof value._bsontype === "string" ? value._bsontype : undefined;

/** A document or value as a typed tree the browser can render, with secrets replaced. */
export const toView = (value: unknown, key = ""): ViewValue => {
  if (key && HIDDEN_KEY.test(key)) {
    return { kind: "hidden" };
  }
  if (value === null || value === undefined) {
    return { kind: "null" };
  }
  if (typeof value === "string") {
    return { kind: "string", value: value.length > STRING_LIMIT ? `${value.slice(0, STRING_LIMIT)}…` : value };
  }
  if (typeof value === "number" || typeof value === "bigint") {
    return { kind: "number", value: String(value) };
  }
  if (typeof value === "boolean") {
    return { kind: "boolean", value };
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? { kind: "other", value: "Invalid Date" }
      : { kind: "date", value: value.toISOString() };
  }
  if (value instanceof ObjectId) {
    return { kind: "objectId", value: value.toHexString() };
  }
  if (Array.isArray(value)) {
    return { kind: "array", items: value.map((item) => toView(item)) };
  }
  if (typeof value === "object") {
    const type = bsonType(value);
    if (type === "Binary") {
      return { kind: "other", value: `Binary(${(value as BSON.Binary).length()} bytes)` };
    }
    if (type) {
      return {
        kind: type === "Long" || type === "Decimal128" || type === "Double" || type === "Int32" ? "number" : "other",
        value: String(value),
      };
    }
    return { kind: "object", entries: Object.entries(value).map(([name, inner]) => [name, toView(inner, name)]) };
  }
  return { kind: "other", value: String(value) };
};

export const listCollectionNames = async (db: Db): Promise<string[]> =>
  (await db.listCollections({ type: "collection" }, { nameOnly: true }).toArray())
    .map((collection) => collection.name)
    // History has its own view (§5a) and isn't a collection to browse or change.
    .filter((name) => !name.startsWith("system.") && name !== COLLECTIONS.atlasHistory)
    .sort((a, b) => a.localeCompare(b));

const storageSize = async (db: Db, name: string): Promise<number | null> => {
  try {
    const [stats] = await db
      .collection(name)
      .aggregate<{ storageStats?: { size?: number } }>([{ $collStats: { storageStats: {} } }])
      .toArray();
    return typeof stats?.storageStats?.size === "number" ? stats.storageStats.size : null;
  } catch {
    // Some Atlas tiers don't allow $collStats; the size is then simply not shown.
    return null;
  }
};

const serverVersion = async (db: Db): Promise<string | null> => {
  try {
    const info = await db.admin().command({ buildInfo: 1 });
    // "8.0.39-patch-a3d0…" → "8.0.39": the build suffix is noise here.
    return typeof info.version === "string" ? (info.version.split("-")[0] ?? info.version) : null;
  } catch {
    return null;
  }
};

export const getDatabaseOverview = async (): Promise<DatabaseOverview> => {
  try {
    const db = await getDb();
    const started = performance.now();
    await db.command({ ping: 1 });
    const pingMs = Math.round(performance.now() - started);
    const names = await listCollectionNames(db);
    const [collections, version] = await Promise.all([
      Promise.all(
        names.map(async (name): Promise<CollectionSummary> => ({
          name,
          count: await db.collection(name).estimatedDocumentCount(),
          size: await storageSize(db, name),
        })),
      ),
      serverVersion(db),
    ]);
    return {
      ok: true,
      host: clusterHost(env.mongodbUri()),
      database: db.databaseName,
      version,
      pingMs,
      collections,
      documents: collections.reduce((sum, collection) => sum + collection.count, 0),
      dataSize: collections.every((collection) => collection.size === null)
        ? null
        : collections.reduce((sum, collection) => sum + (collection.size ?? 0), 0),
    };
  } catch (err) {
    log.error({ err }, "data atlas: database overview failed");
    return { ok: false };
  }
};

const summaryOf = (document: Document): CollectionPage["documents"][number]["summary"] =>
  SUMMARY_KEYS.filter((key) => key in document && !HIDDEN_KEY.test(key))
    .map((key) => ({ key, value: toView(document[key], key) }))
    .filter(({ value }) => value.kind !== "object" && value.kind !== "array" && value.kind !== "null")
    .slice(0, SUMMARY_COUNT);

/* ------------------------------------------------------------------ fields */

/** Documents read to learn a collection's fields (newest first). */
const SAMPLE_SIZE = 200;
const MAX_FIELDS = 80;
const MAX_COLUMNS = 12;
/** Field names safe to put in a query path: no dots, no `$` operators. */
const SAFE_KEY = /^[A-Za-z_][\w-]*$/;
const QUERY_TIME_MS = 5000;

const NUMBER_TYPES = new Set(["Long", "Decimal128", "Double", "Int32"]);

const fieldType = (value: unknown): FieldType | null => {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === "string") {
    return "string";
  }
  if (typeof value === "number" || typeof value === "bigint") {
    return "number";
  }
  if (typeof value === "boolean") {
    return "boolean";
  }
  if (value instanceof Date) {
    return "date";
  }
  if (value instanceof ObjectId) {
    return "objectId";
  }
  if (Array.isArray(value)) {
    return "array";
  }
  if (typeof value === "object") {
    const type = bsonType(value);
    if (type) {
      return NUMBER_TYPES.has(type) ? "number" : "mixed";
    }
    return "object";
  }
  return "mixed";
};

const isHiddenPath = (path: string) => path.split(".").some((segment) => HIDDEN_KEY.test(segment));

type Seen = Map<string, { type: FieldType | null; count: number; order: number }>;

const note = (seen: Seen, path: string, value: unknown) => {
  const type = fieldType(value);
  const entry = seen.get(path);
  if (!entry) {
    seen.set(path, { type, count: 1, order: seen.size });
    return;
  }
  entry.count += 1;
  if (type && entry.type !== type) {
    entry.type = entry.type === null ? type : "mixed";
  }
};

/** Fields of the sampled documents: top level and one level down, hidden and unsafe names left out. */
const sampleFields = (documents: Document[]): { fields: FieldInfo[]; columns: string[] } => {
  const seen: Seen = new Map();
  for (const document of documents) {
    for (const [key, value] of Object.entries(document)) {
      if (!SAFE_KEY.test(key) || HIDDEN_KEY.test(key)) {
        continue;
      }
      note(seen, key, value);
      if (fieldType(value) !== "object") {
        continue;
      }
      for (const [inner, innerValue] of Object.entries(value as Document)) {
        if (SAFE_KEY.test(inner) && !HIDDEN_KEY.test(inner)) {
          note(seen, `${key}.${inner}`, innerValue);
        }
      }
    }
  }
  const entries = [...seen.entries()];
  // Every top-level field makes the list; nested ones fill what's left, most common first.
  const topLevel = entries.filter(([path]) => !path.includes("."));
  const nested = entries
    .filter(([path]) => path.includes("."))
    .sort(([, x], [, y]) => y.count - x.count || x.order - y.order)
    .slice(0, Math.max(0, MAX_FIELDS - topLevel.length));
  const fields = [...topLevel, ...nested]
    .map(([path, { type }]) => ({ path, type: type ?? "mixed" }))
    .sort((a, b) => (a.path === "_id" ? -1 : b.path === "_id" ? 1 : a.path.localeCompare(b.path)))
    .slice(0, MAX_FIELDS);
  const columns = entries
    .filter(([path]) => !path.includes("."))
    .sort(([a, x], [b, y]) => (a === "_id" ? -1 : b === "_id" ? 1 : y.count - x.count || x.order - y.order))
    .map(([path]) => path)
    .slice(0, MAX_COLUMNS);
  return { fields, columns };
};

/* ----------------------------------------------------------------- filters */

const DAY_MS = 86_400_000;
const OBJECT_ID = /^[a-f\d]{24}$/i;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const contains = (text: string) => ({ $regex: escapeRegex(text), $options: "i" });

/** The typed value for a filter, or undefined when it can't be read as the field's type. */
const parseValue = (type: FieldType, raw: string): unknown => {
  switch (type) {
    case "number": {
      const number = Number(raw);
      return raw.trim() !== "" && Number.isFinite(number) ? number : undefined;
    }
    case "boolean":
      return raw === "true" ? true : raw === "false" ? false : undefined;
    case "date": {
      const date = new Date(raw);
      return Number.isNaN(date.getTime()) ? undefined : date;
    }
    case "objectId":
      return OBJECT_ID.test(raw) ? new ObjectId(raw) : undefined;
    case "string":
    case "mixed":
      return raw;
    case "object":
    case "array":
      return undefined;
  }
};

/** A date filter on a whole day ("2026-12-05"): is / is not that UTC day, after it, before it. */
const dayCondition = (op: AtlasFilter["op"], day: Date): Document | null => {
  const start = new Date(day.getTime());
  const end = new Date(start.getTime() + DAY_MS);
  switch (op) {
    case "eq":
      return { $gte: start, $lt: end };
    case "ne":
      return { $not: { $gte: start, $lt: end } };
    case "gt":
      return { $gte: end };
    case "lt":
      return { $lt: start };
    default:
      return null;
  }
};

/** The Mongo condition for one filter, or null when the filter can't apply to this field. */
const condition = (filter: AtlasFilter, type: FieldType): Document | null => {
  if (!OPS_FOR[type].includes(filter.op)) {
    return null;
  }
  // null and a missing field read the same here: "is missing" finds both.
  if (filter.op === "exists") {
    return { $ne: null };
  }
  if (filter.op === "missing") {
    return { $eq: null };
  }
  if (!filter.value) {
    return null;
  }
  if (filter.op === "contains") {
    return contains(filter.value);
  }
  const value = parseValue(type, filter.value);
  if (value === undefined) {
    return null;
  }
  if (value instanceof Date && DATE_ONLY.test(filter.value)) {
    return dayCondition(filter.op, value);
  }
  const operator = { eq: "$eq", ne: "$ne", gt: "$gt", lt: "$lt" }[filter.op as "eq" | "ne" | "gt" | "lt"];
  return { [operator]: value };
};

/** Search: "contains" across every text field, plus an exact `_id`. */
const searchCondition = (q: string, fields: FieldInfo[]): Document => {
  const text = fields
    .filter((field) => field.type === "string" || field.type === "mixed")
    .map((field) => ({ [field.path]: contains(q) }));
  const id = OBJECT_ID.test(q) ? [{ _id: new ObjectId(q) }] : [];
  const any = [...text, ...id];
  // Nothing to search in: match nothing rather than everything.
  return { $or: any.length > 0 ? any : [{ _id: { $exists: false } }] };
};

type Applied = { filter: Document; query: Omit<AtlasQuery, "page"> };

/** The Mongo filter and the query as applied: only known, visible fields and readable values. */
const applyQuery = (query: AtlasQuery, fields: FieldInfo[]): Applied => {
  const types = new Map(fields.map((field) => [field.path, field.type]));
  const typeOf = (path: string) => (isHiddenPath(path) ? undefined : types.get(path));

  const filters: AtlasFilter[] = [];
  const and: Document[] = [];
  for (const filter of query.filters) {
    const type = typeOf(filter.path);
    const built = type ? condition(filter, type) : null;
    if (built) {
      filters.push(needsValue(filter.op) ? filter : { ...filter, value: "" });
      and.push({ [filter.path]: built });
    }
  }
  if (query.q) {
    and.push(searchCondition(query.q, fields));
  }

  const sortType = query.sort ? typeOf(query.sort.path) : undefined;
  const sort: AtlasSort | null =
    query.sort && sortType && SORTABLE.includes(sortType) && !(query.sort.path === "_id" && query.sort.dir === "desc")
      ? query.sort
      : null;

  return {
    filter: and.length === 0 ? {} : and.length === 1 ? (and[0] ?? {}) : { $and: and },
    query: { q: query.q, filters, sort, view: query.view },
  };
};

const sortSpec = (sort: AtlasSort | null): Record<string, 1 | -1> => {
  if (!sort) {
    return { _id: -1 };
  }
  const dir = sort.dir === "asc" ? 1 : -1;
  return sort.path === "_id" ? { _id: dir } : { [sort.path]: dir, _id: -1 };
};

/* -------------------------------------------------------------------- page */

/** One page of a collection, or null when `name` isn't one of its collections. */
const readCollectionPage = async (name: string, requested: AtlasQuery): Promise<CollectionPage | null> => {
  const db = await getDb();
  if (!(await listCollectionNames(db)).includes(name)) {
    return null;
  }
  const collection = db.collection(name);
  const sample = await collection
    .find({}, { sort: { _id: -1 }, limit: SAMPLE_SIZE, maxTimeMS: QUERY_TIME_MS })
    .toArray();
  const { fields, columns } = sampleFields(sample);
  const { filter, query } = applyQuery(requested, fields);
  const filtered = Object.keys(filter).length > 0;

  const [total, matched] = await Promise.all([
    collection.countDocuments({}, { maxTimeMS: QUERY_TIME_MS }),
    filtered ? collection.countDocuments(filter, { maxTimeMS: QUERY_TIME_MS }) : null,
  ]);
  const count = matched ?? total;
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const page = Math.min(Math.max(1, requested.page), pages);
  const [documents, indexes] = await Promise.all([
    collection
      .find(filter, {
        sort: sortSpec(query.sort),
        skip: (page - 1) * PAGE_SIZE,
        limit: PAGE_SIZE,
        maxTimeMS: QUERY_TIME_MS,
      })
      .toArray(),
    collection.indexes().catch(() => []),
  ]);
  return {
    name,
    total,
    matched: count,
    page,
    pages,
    indexes: indexes.map((index) => String(index.name ?? "")).filter(Boolean),
    fields,
    columns,
    query: { ...query, page },
    documents: documents.map((document) => ({
      id: toView(document._id),
      summary: summaryOf(document),
      size: BSON.calculateObjectSize(document),
      tree: toView(document),
    })),
  };
};

export type CollectionResult = { ok: true; page: CollectionPage | null } | { ok: false };

/**
 * One page of a collection: search, filters and sort applied (newest first by default).
 * A failed or timed-out query comes back as `{ ok: false }`, so the page can say so
 * instead of showing an empty collection.
 */
export const getCollectionPage = async (name: string, query: AtlasQuery): Promise<CollectionResult> => {
  try {
    return { ok: true, page: await readCollectionPage(name, query) };
  } catch (err) {
    log.error({ err, collection: name }, "data atlas: collection page failed");
    return { ok: false };
  }
};
