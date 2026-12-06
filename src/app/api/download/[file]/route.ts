import { getDownloadFile } from "@/lib/server/downloads/files";
import { createMemoryRate } from "@/lib/server/http/memory-rate";
import { getClientIp } from "@/lib/server/http/request";
import { HTTP_STATUS, fail } from "@/lib/server/http/responses";
import { withApi } from "@/lib/server/http/with-api";

/**
 * GET /api/download/:file -> the file, as an attachment (docs/features/DOWNLOADS.md).
 * Public. The key picks an entry of `site_screens/downloads`; the visitor never names an
 * address, so this can't fetch anything else. PDFs only, rate limited, never embeddable
 * (the sandbox CSP is set in next.config.ts, which would override one set here).
 */

type Route = RouteContext<"/api/download/[file]">;

const KEY = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_KEY = 40;

/** 20 downloads per client per 10 minutes. */
const rate = createMemoryRate({ max: 20, windowMs: 10 * 60 * 1000 });

const notFound = () => fail(HTTP_STATUS.notFound, "not_found", "No such file.");

/** Other sites may link to a file (a click opens it) but not fetch or embed it. */
const isCrossSiteEmbed = (request: Request) =>
  request.headers.get("sec-fetch-site") === "cross-site" && request.headers.get("sec-fetch-mode") !== "navigate";

/** `attachment` with an ASCII fallback name and the exact name in RFC 5987 form. */
const disposition = (fileName: string) =>
  `attachment; filename="${fileName.replace(/[^\w\-. ()]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;

const FILE_HEADERS = {
  "Content-Type": "application/pdf",
  "Cache-Control": "private, max-age=300",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Robots-Tag": "noindex",
} as const;

export const GET = withApi<Route>(async (request, { log }, route) => {
  const { file } = await route.params;
  if (file.length > MAX_KEY || !KEY.test(file)) {
    return notFound();
  }
  if (isCrossSiteEmbed(request)) {
    log.warn({ file }, "download: cross-site embed refused");
    return fail(HTTP_STATUS.forbidden, "forbidden", "Open this file from the site.");
  }
  const limit = rate(getClientIp(request));
  if (!limit.allowed) {
    log.warn({ file }, "download: rate limited");
    return fail(HTTP_STATUS.tooManyRequests, "rate_limited", "Too many downloads. Please try again later.", {
      headers: { "Retry-After": String(limit.retryAfterSeconds) },
    });
  }

  const download = await getDownloadFile(file);
  if (download === null) {
    return notFound();
  }
  if (download === "unavailable") {
    return fail(
      HTTP_STATUS.badGateway,
      "download_unavailable",
      "This file can't be fetched right now. Please try again soon.",
    );
  }

  const headers = { ...FILE_HEADERS, ETag: download.etag };
  if (request.headers.get("if-none-match") === download.etag) {
    return new Response(null, { status: 304, headers });
  }
  log.info({ file, bytes: download.bytes.byteLength }, "download: served");
  return new Response(new Uint8Array(download.bytes), {
    status: HTTP_STATUS.ok,
    headers: {
      ...headers,
      "Content-Length": String(download.bytes.byteLength),
      "Content-Disposition": disposition(download.fileName),
    },
  });
});
