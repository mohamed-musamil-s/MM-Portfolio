import { z } from "zod";
import { deleteDocuments } from "@/lib/server/database/editor";
import { HTTP_STATUS, fail, ok } from "@/lib/server/http/responses";
import { withStudioApi } from "@/lib/server/http/with-api";
import { MAX_BULK } from "@/lib/shared/database/bulk";

/**
 * Data Atlas bulk delete (docs/screens/STUDIO_DATABASE_BUSINESS.md §5).
 *   POST <- { collection, ids: [<_id as Extended JSON>, …] }  -> { deleted, skipped }
 * Needs an admin session (401) and the same origin (withApi). Each document is recorded in
 * History before it goes. Refused: locked (403), missing collection (404).
 */

const body = z.object({
  collection: z.string().min(1).max(120),
  ids: z.array(z.string().min(1).max(2000)).min(1).max(MAX_BULK),
});

export const POST = withStudioApi(async (request, { session }) => {
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return fail(HTTP_STATUS.badRequest, "invalid_input", "Expected { collection, ids }.");
  }
  const result = await deleteDocuments(parsed.data, session.email);
  if (result.ok) {
    return ok(result.value);
  }
  return result.error === "locked"
    ? fail(HTTP_STATUS.forbidden, "locked", "locked")
    : result.error === "missing"
      ? fail(HTTP_STATUS.notFound, "missing", "missing")
      : fail(HTTP_STATUS.badRequest, result.error, result.error);
});
