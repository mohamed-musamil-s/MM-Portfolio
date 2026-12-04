import type { ViewValue } from "./view";

/*
 * Data Atlas editing rules shared by the server and the drawer
 * (docs/screens/STUDIO_DATABASE_BUSINESS.md §5).
 */

/** Why a collection is read-only in Data Atlas: another studio tool owns it, or it holds security records. */
export const LOCK_REASONS = ["contentForge", "history", "launchpad", "security"] as const;
export type LockReason = (typeof LOCK_REASONS)[number];

const LOCKED: Readonly<Record<string, LockReason>> = {
  site_screens: "contentForge",
  site_screen_versions: "history",
  site_settings: "launchpad",
  admin_users: "security",
  sessions: "security",
  auth_attempts: "security",
};

/** The reason a collection can't be edited, or null when it can. */
export const lockReason = (collection: string): LockReason | null =>
  Object.hasOwn(LOCKED, collection) ? (LOCKED[collection] ?? null) : null;

/** What a hidden value reads as in the editor and in copied JSON; saving keeps the stored value. */
export const HIDDEN_PLACEHOLDER = "[hidden]";

/** Why a save was refused; each has its own message in the copy. */
export const EDIT_ERRORS = ["json", "object", "id", "hidden", "conflict", "missing", "locked", "failed"] as const;
export type EditError = (typeof EDIT_ERRORS)[number];

export const isEditError = (code: unknown): code is EditError =>
  typeof code === "string" && (EDIT_ERRORS as readonly string[]).includes(code);

/** The stored document as editor text, and a fingerprint to spot changes made meanwhile. */
export type EditableDocument = { json: string; stamp: string };

/** What a save returns: the editor text again, plus the new document as the drawer shows it. */
export type SavedDocument = EditableDocument & { tree: ViewValue; size: number };

export const DOCUMENT_API = "/api/studio/database/document";
/** Largest editor text accepted (the API takes 256 KB bodies). */
export const MAX_DOCUMENT_CHARS = 200_000;
