/* Data Atlas bulk delete (docs/screens/STUDIO_DATABASE_BUSINESS.md §5), shared by the API and the table. */

/** POST { collection, ids } -> BulkDeleted. */
export const BULK_DELETE_API = "/api/studio/database/bulk-delete";

/** Most documents one bulk delete takes. */
export const MAX_BULK = 100;

/** `skipped`: ids that matched no document (already gone or unreadable). */
export type BulkDeleted = { deleted: number; skipped: number };
