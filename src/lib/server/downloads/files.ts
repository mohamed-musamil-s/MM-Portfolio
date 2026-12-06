import "server-only";
import { createHash } from "node:crypto";
import { getScreenContent } from "../content/screens";
import { getLogger } from "../logger";
import type { DownloadFile } from "@/lib/shared/content/downloads-schema";
import { isAllowedDownloadSource } from "@/lib/shared/downloads";

/*
 * Site downloads (docs/features/DOWNLOADS.md §4): the file behind a key, fetched from its
 * allowed source and kept for a while. Only PDFs, size and time capped, no redirects.
 */

const log = getLogger("api");

const MAX_BYTES = 10 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 8000;
/** How long a fetched copy is served before the source is asked again. */
const FRESH_MS = 10 * 60 * 1000;
const PDF_MAGIC = "%PDF-";

export type DownloadPayload = { fileName: string; bytes: Uint8Array; etag: string };

type Held = { source: string; bytes: Uint8Array; etag: string; fetchedAt: number };

/** The last good copy per key; per server instance. */
const held = new Map<string, Held>();
/** One fetch per key at a time. */
const pending = new Map<string, Promise<Held>>();

class DownloadSourceError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = "DownloadSourceError";
  }
}

const readCapped = async (response: Response): Promise<Uint8Array> => {
  if (Number(response.headers.get("content-length") ?? "0") > MAX_BYTES) {
    throw new DownloadSourceError("too large");
  }
  if (!response.body) {
    throw new DownloadSourceError("empty body");
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw new DownloadSourceError("too large");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
};

const isPdf = (bytes: Uint8Array) => Buffer.from(bytes.subarray(0, PDF_MAGIC.length)).toString("latin1") === PDF_MAGIC;

const fetchSource = async (source: string): Promise<Held> => {
  // Checked again here: the schema allows it, but a stored value is never trusted blindly.
  if (!isAllowedDownloadSource(source)) {
    throw new DownloadSourceError("host not allowed");
  }
  const response = await fetch(source, {
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { accept: "application/pdf" },
  });
  if (!response.ok) {
    throw new DownloadSourceError(`status ${response.status}`);
  }
  const bytes = await readCapped(response);
  if (!isPdf(bytes)) {
    throw new DownloadSourceError("not a pdf");
  }
  const etag = `"${createHash("sha256").update(bytes).digest("base64url").slice(0, 27)}"`;
  return { source, bytes, etag, fetchedAt: Date.now() };
};

const refresh = (file: DownloadFile): Promise<Held> => {
  const running = pending.get(file.key);
  if (running) return running;
  const next = fetchSource(file.source)
    .then((copy) => {
      held.set(file.key, copy);
      return copy;
    })
    .finally(() => pending.delete(file.key));
  pending.set(file.key, next);
  return next;
};

/**
 * The file for a key: `null` when no such key is listed, `"unavailable"` when the source
 * fails and there is no earlier copy of the same source to fall back on.
 */
export const getDownloadFile = async (key: string): Promise<DownloadPayload | null | "unavailable"> => {
  const { files } = await getScreenContent("downloads");
  const file = files.find((entry) => entry.key === key);
  if (!file) {
    return null;
  }
  const copy = held.get(key);
  const usable = copy?.source === file.source ? copy : undefined;
  if (usable && Date.now() - usable.fetchedAt < FRESH_MS) {
    return { fileName: file.fileName, bytes: usable.bytes, etag: usable.etag };
  }
  try {
    const fresh = await refresh(file);
    return { fileName: file.fileName, bytes: fresh.bytes, etag: fresh.etag };
  } catch (err) {
    log.error({ key, source: file.source, err }, "download source failed");
    return usable ? { fileName: file.fileName, bytes: usable.bytes, etag: usable.etag } : "unavailable";
  }
};
