/*
 * Offline fallback (docs/screens/OFFLINE_BUSINESS.md §2).
 *
 * Page loads go to the network first; only when the network fails does the
 * worker answer with the saved offline page. Script, style, font and texture
 * requests also fall back to the saved copies, so that page still runs offline.
 * Nothing else is touched: data, images, API calls and the studio always come
 * from the network, so nothing is ever served stale.
 */

const CACHE = "offline-v1";
const OFFLINE_URL = "/offline";

/** Same-origin files the offline page needs, as they appear in its HTML, scripts and styles. */
const NEXT_FILE = /\/_next\/static\/[^"'\s\\)]+/g;
/** Chunks the runtime loads by itself are named without the /_next/ prefix. */
const CHUNK_NAME = /["'](static\/(?:chunks|media|css)\/[^"'\s\\]+)["']/g;
const CSS_URL = /url\(\s*["']?(\/[^"')\s]+)["']?\s*\)/g;
/** A ceiling on how many files one save may store. */
const MAX_FILES = 300;

const isFallbackFile = (pathname) => pathname.startsWith("/_next/static/") || pathname.startsWith("/textures/");

/** One spelling per file: decoded ("[" and "@", not "%5B" and "%40"), whichever way the browser asks. */
const normalize = (path) => {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
};

const referencesIn = (text) => {
  const found = [];
  for (const [path] of text.matchAll(NEXT_FILE)) found.push(path);
  for (const [, name] of text.matchAll(CHUNK_NAME)) found.push(`/_next/${name}`);
  for (const [, path] of text.matchAll(CSS_URL)) {
    if (!path.startsWith("//")) found.push(path);
  }
  return found.map(normalize);
};

const isText = (file) => /\.(?:js|css)$/.test(file.split("?")[0]);

/**
 * Saves /offline and every file it needs: the files its HTML names, then whatever those
 * scripts and styles name in turn (chunks the runtime loads later, fonts, textures).
 */
const saveOfflinePage = async () => {
  const page = await fetch(OFFLINE_URL, { cache: "no-store" });
  if (!page.ok) {
    return;
  }
  const cache = await caches.open(CACHE);
  const seen = new Set(referencesIn(await page.clone().text()));
  const queue = [...seen];

  while (queue.length > 0) {
    const batch = queue.splice(0, 12);
    await Promise.all(
      batch.map(async (file) => {
        try {
          const response = await fetch(file);
          if (!response.ok) {
            return;
          }
          if (isText(file)) {
            for (const next of referencesIn(await response.clone().text())) {
              if (!seen.has(next) && seen.size <= MAX_FILES) {
                seen.add(next);
                queue.push(next);
              }
            }
          }
          await cache.put(file, response);
        } catch {
          // Skip a file that fails; the page still renders from its HTML.
        }
      }),
    );
  }
  await cache.put(OFFLINE_URL, page);

  // Files from an older build are no longer named by the page: drop them.
  const kept = new Set([...seen, OFFLINE_URL].map((path) => new URL(path, self.location.origin).href));
  const stored = await cache.keys();
  await Promise.all(stored.filter((request) => !kept.has(request.url)).map((request) => cache.delete(request)));
};

self.addEventListener("install", (event) => {
  event.waitUntil(saveOfflinePage().catch(() => undefined));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)));
      await self.registration.navigationPreload?.enable();
      await self.clients.claim();
    })(),
  );
});

/** The page asks once per browser session, so content edits reach the saved copy. */
self.addEventListener("message", (event) => {
  if (event.data?.type === "refresh-offline") {
    event.waitUntil(saveOfflinePage().catch(() => undefined));
  }
});

/** The preloaded response if there is one, else a normal fetch; null only when the network fails. */
const fromNetwork = async (event) => {
  try {
    const preloaded = await event.preloadResponse;
    if (preloaded) {
      return preloaded;
    }
  } catch {
    // A failed preload still gets a normal try below.
  }
  try {
    return await fetch(event.request);
  } catch {
    return null;
  }
};

const pageOrOffline = async (event) =>
  (await fromNetwork(event)) ?? (await caches.match(OFFLINE_URL)) ?? Response.error();

const fileOrSaved = async (request) => {
  try {
    return await fetch(request);
  } catch (error) {
    const { pathname } = new URL(request.url);
    const saved = await caches.match(normalize(pathname), { ignoreSearch: true });
    if (saved) {
      return saved;
    }
    throw error;
  }
};

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") {
    return;
  }
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }
  if (request.mode === "navigate") {
    event.respondWith(pageOrOffline(event));
    return;
  }
  if (isFallbackFile(url.pathname)) {
    event.respondWith(fileOrSaved(request));
  }
});
