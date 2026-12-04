import type { Db } from "mongodb";
import { getLogger } from "../logger";
import {
  adminUsersCollection,
  atlasHistoryCollection,
  authAttemptsCollection,
  contactConversationsCollection,
  screenVersionsCollection,
  sessionsCollection,
} from "./collections";

const log = getLogger("db");

/**
 * Idempotent: createIndex is a no-op when an identical index already exists.
 * Names must match the indexes already present in the Atlas database, because
 * MongoDB rejects the same key + options under a different name
 * (IndexOptionsConflict).
 */
export const ensureIndexes = async (db: Db): Promise<void> => {
  await Promise.all([
    adminUsersCollection(db).createIndex({ email: 1 }, { unique: true, name: "admin_email_unique" }),
    sessionsCollection(db).createIndex({ tokenHash: 1 }, { unique: true, name: "tokenHash_unique" }),
    // TTL: MongoDB removes sessions once expiresAt passes.
    sessionsCollection(db).createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "session_ttl" }),
    authAttemptsCollection(db).createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "attempt_ttl" }),
    // The studio inbox lists newest first; the contact rate limit counts recent sends per client.
    contactConversationsCollection(db).createIndex({ lastMessageAt: -1 }, { name: "conversation_recent" }),
    screenVersionsCollection(db).createIndex({ slug: 1, version: -1 }, { unique: true, name: "screen_version" }),
    contactConversationsCollection(db).createIndex(
      { "meta.ipHash": 1, createdAt: -1 },
      { name: "conversation_by_client" },
    ),
    // Data Atlas History: newest first, and one document's changes.
    atlasHistoryCollection(db).createIndex({ at: -1 }, { name: "history_recent" }),
    atlasHistoryCollection(db).createIndex({ collection: 1, documentId: 1, at: -1 }, { name: "history_by_document" }),
  ]);
  log.info("mongodb indexes ensured");
};
