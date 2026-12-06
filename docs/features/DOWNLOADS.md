# Feature: Downloads (`/api/download/{file}`)

Version 1.0, 2026-12-06. Every file a visitor can download from the portfolio (the resume today) is served from the site's own address. The visitor never sees or leaves for the place the file is stored, and the API cannot be used to fetch anything else.

---

## 1. Business purpose

| Goal                       | How it is delivered                                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Downloads stay on the site | Links point to `/api/download/resume`, not to GitHub. The file arrives as a download named like `Name_Resume.pdf`. |
| The file is easy to change | The stored file's address lives in MongoDB (`site_screens/downloads`), edited in Content Forge. No deploy needed.  |
| Nobody can misuse the API  | Only files listed in that record can be served, only from allowed hosts, only PDFs, size and rate capped (see §4). |
| It keeps working           | The server keeps a copy for 10 minutes; if the source is down it serves the last good copy.                        |

## 2. Where downloads appear

| Place                              | Link                                                                   |
| ---------------------------------- | ---------------------------------------------------------------------- |
| Home, About (`about.primary`)      | `/api/download/resume`, downloads in place (no new tab).               |
| Home, Contact details (Resume row) | `/api/download/resume`, downloads in place.                            |
| Chat bot resume card               | The card's download button uses the Contact link, so the same address. |

Any content link that starts with `/api/download/` is treated as a file: no new tab, the browser's `download` attribute set, and the chat bot shows it as a file card.

## 3. Content source: database only

| Item                  | Value                                                                                                 |
| --------------------- | ----------------------------------------------------------------------------------------------------- |
| Collection / document | `site_screens`, `_id: "downloads"`                                                                    |
| Schema                | `src/lib/shared/content/downloads-schema.ts` (zod), registered in `SCREEN_SCHEMAS`                    |
| Read path             | Server only: `getDownloadFile(key)` (`src/lib/server/downloads/files.ts`). Never sent to the browser. |
| Write path            | `PUT /api/studio/screens/downloads` (admin session); edited in Content Forge ("Downloads")            |

Each entry of `files` (at most 10):

| Field      | Rule                                                                                                         |
| ---------- | ------------------------------------------------------------------------------------------------------------ |
| `key`      | The address part: lowercase letters, digits and dashes, 1 to 40 (`resume` → `/api/download/resume`). Unique. |
| `fileName` | The name the visitor's browser saves: letters, digits, `_ - . ( )` and spaces, ending in `.pdf`, at most 80. |
| `source`   | Where the file is stored: an `https` address on an allowed host (§4).                                        |

The seed creates the record with no files; the real entry is set in the database.

## 4. Security rules

| Rule                        | Detail                                                                                                                                                                                              |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No open proxy               | The visitor names a key, never an address. Unknown keys get 404 `not_found`.                                                                                                                        |
| Allowed hosts only          | `source` must be `https` on `DOWNLOAD_HOSTS` (`raw.githubusercontent.com`). Checked when content is saved and again before each fetch. Adding a host is a code change.                              |
| No redirects                | The server refuses a source that redirects, so an allowed host can't send it elsewhere.                                                                                                             |
| PDF only, checked           | The fetched bytes must start with `%PDF-`; anything else is refused. Served as `application/pdf`, whatever the source says.                                                                         |
| Size and time caps          | At most 10 MB; the fetch gives up after 8 seconds.                                                                                                                                                  |
| Rate limit                  | 20 downloads per client (IP) per 10 minutes, then 429 with `Retry-After`. Kept in server memory (per instance).                                                                                     |
| No embedding by other sites | A cross-site request that isn't a plain link click (`Sec-Fetch-Mode` other than `navigate`) gets 403. Links shared elsewhere still work.                                                            |
| Safe response               | `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`, `Cross-Origin-Resource-Policy: same-origin`, `X-Robots-Tag: noindex`. |
| Caching                     | Browser: `private, max-age=300` with an `ETag` (304 when unchanged). Server: a 10-minute copy per file, refreshed when the source address changes.                                                  |
| Errors leak nothing         | Source failures answer 502 `download_unavailable`; the source address is only in the server log.                                                                                                    |

## 5. Answers

| Case                                                           | Status | Body                                          |
| -------------------------------------------------------------- | ------ | --------------------------------------------- |
| File served                                                    | 200    | The PDF                                       |
| Same file, `If-None-Match` matches                             | 304    | None                                          |
| Unknown or malformed key                                       | 404    | `{ ok: false, error: { code: "not_found" } }` |
| Cross-site embed or fetch                                      | 403    | `forbidden`                                   |
| Too many downloads                                             | 429    | `rate_limited`, `Retry-After`                 |
| Source down, redirected, too big, not a PDF, and no saved copy | 502    | `download_unavailable`                        |
