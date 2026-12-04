import { z } from "zod";
import { restoreDeleted } from "@/lib/server/database/history";
import { HTTP_STATUS, fail, ok } from "@/lib/server/http/responses";
import { withStudioApi } from "@/lib/server/http/with-api";

/**
 * Data Atlas restore (docs/screens/STUDIO_DATABASE_BUSINESS.md §5a).
 *   POST <- { entry: <History entry id> }  -> { collection }
 * Needs an admin session (401) and the same origin (withApi). Refusals carry the reason
 * as the error code: exists (409), already (409), missing (404), locked (403).
 */

const body = z.object({ entry: z.string().regex(/^[a-f0-9]{24}$/i) });

const STATUS = {
  exists: HTTP_STATUS.conflict,
  already: HTTP_STATUS.conflict,
  missing: HTTP_STATUS.notFound,
  locked: HTTP_STATUS.forbidden,
  failed: HTTP_STATUS.badRequest,
} as const;

export const POST = withStudioApi(async (request, { session }) => {
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return fail(HTTP_STATUS.badRequest, "invalid_input", "Expected { entry }.");
  }
  const result = await restoreDeleted(parsed.data.entry, session.email);
  return result.ok
    ? ok({ collection: result.collection })
    : fail(STATUS[result.error], result.error, result.error, {
        details: result.collection ? { collection: result.collection } : undefined,
      });
});
