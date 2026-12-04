import { z } from "zod";
import { deleteDocument, loadForEdit, saveEdit, type EditResult } from "@/lib/server/database/editor";
import { HTTP_STATUS, fail, ok } from "@/lib/server/http/responses";
import { withStudioApi } from "@/lib/server/http/with-api";
import { MAX_DOCUMENT_CHARS, type EditError } from "@/lib/shared/database/edit";

/**
 * Data Atlas editing (docs/screens/STUDIO_DATABASE_BUSINESS.md §5).
 *   GET ?c=<collection>&id=<_id as Extended JSON>        -> { json, stamp }
 *   PUT <- { collection, id, json, stamp }                  -> { json, stamp, tree, size }
 *   DELETE ?c=<collection>&id=<_id as Extended JSON>     -> null (recorded in History, restorable)
 * All need an admin session (401); PUT and DELETE are same-origin only (withApi).
 * Refusals carry the reason as the error code (json, object, id, hidden, conflict, missing, locked).
 */

const target = { collection: z.string().min(1).max(120), id: z.string().min(1).max(2000) };
const putBody = z.object({ ...target, json: z.string().max(MAX_DOCUMENT_CHARS), stamp: z.string().length(64) });

const STATUS: Record<Exclude<EditError, "failed">, 400 | 403 | 404 | 409 | 422> = {
  json: HTTP_STATUS.unprocessable,
  object: HTTP_STATUS.unprocessable,
  id: HTTP_STATUS.unprocessable,
  hidden: HTTP_STATUS.unprocessable,
  conflict: HTTP_STATUS.conflict,
  missing: HTTP_STATUS.notFound,
  locked: HTTP_STATUS.forbidden,
};

const respond = <T>(result: EditResult<T>) =>
  result.ok
    ? ok(result.value)
    : fail(
        result.error === "failed" ? HTTP_STATUS.badRequest : STATUS[result.error],
        result.error,
        result.detail ?? result.error,
        { details: result.detail ? { detail: result.detail } : undefined },
      );

const readTarget = (request: Request & { nextUrl: URL }) =>
  z.object(target).safeParse({
    collection: request.nextUrl.searchParams.get("c"),
    id: request.nextUrl.searchParams.get("id"),
  });

const badTarget = () => fail(HTTP_STATUS.badRequest, "invalid_input", "Expected ?c=<collection>&id=<_id>.");

export const GET = withStudioApi(async (request) => {
  const query = readTarget(request);
  return query.success ? respond(await loadForEdit(query.data)) : badTarget();
});

export const DELETE = withStudioApi(async (request, { session }) => {
  const query = readTarget(request);
  return query.success ? respond(await deleteDocument(query.data, session.email)) : badTarget();
});

export const PUT = withStudioApi(async (request, { session }) => {
  const body = putBody.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return fail(HTTP_STATUS.badRequest, "invalid_input", "Expected { collection, id, json, stamp }.");
  }
  return respond(await saveEdit(body.data, session.email));
});
