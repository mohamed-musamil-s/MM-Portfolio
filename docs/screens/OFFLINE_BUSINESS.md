# Screen: Offline (`/offline`, no internet), Business Spec

Version 1.0, 2026-12-03. **One viewport, no scrolling, clean ivory canvas, signal orange as the single accent.** When the visitor has no internet, the site still answers: a page that says so plainly, shows what to check, keeps trying by itself and puts the visitor back where they were the moment the connection returns. Public surface. Look: [STYLE.md](../STYLE.md). Motion: [ANIMATION_UI.md](../ANIMATION_UI.md).

---

## 1. Business purpose

A dropped connection shouldn't look like a broken site. Without this, the browser shows its own grey "No internet" page and the visitor leaves.

| Goal                         | How the screen delivers it                                                                                              |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Make the problem obvious     | `YOU'RE OFFLINE.` heading, a drawn unplugged cable and a live `● NO CONNECTION` status. No jargon.                      |
| Help without asking anything | Three short things to check (airplane mode, Wi-Fi or data, router).                                                     |
| Recover by itself            | The page checks the connection every few seconds and reloads the page the visitor wanted as soon as it's back.          |
| Let the visitor act          | A `TRY AGAIN` button checks right away.                                                                                 |
| Don't interrupt reading      | If the connection drops while a page is already open, a small notice appears instead; the page stays readable.          |
| Stay on brand                | Same canvas, type, monogram and orange accent as `/maintenance` and `/404`.                                             |
| No content in code           | Every word lives in MongoDB (see §3). The service worker keeps a copy of the page, so the words show even when offline. |

## 2. Where it appears

| Situation                                        | Result                                                                                                                                                                          |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Opening or reloading any page with no connection | The service worker answers with the saved offline page. The address bar keeps the address the visitor asked for.                                                                |
| The connection comes back (offline page open)    | Status flips to `● BACK ONLINE`, the cable plugs in, and about a second later the page reloads the address the visitor asked for.                                               |
| `/offline` opened directly while online          | The page shows its offline design but, once it confirms the connection, takes the visitor to `/` (it never reloads itself in a loop).                                           |
| The connection drops while a public page is open | A small notice slides in bottom-left: `● YOU'RE OFFLINE` and one line. The page stays as it is. When the connection returns it says `BACK ONLINE` and leaves after 2.5 seconds. |
| Asking the chat bot while offline                | The bot replies with the offline line (`assistant.errors.offline`) instead of the generic failure.                                                                              |
| The very first visit happens offline             | Nothing can be shown (no saved copy yet); the browser's own page appears. The copy is saved on the first online visit.                                                          |

### Service worker (`public/sw.js`)

- Registered from the root layout on every page (scope `/`), in every environment, once the page has loaded and gone idle (`whenPageIdle`, `src/hooks/usePageIdle.ts`): saving the offline copy downloads its files, which must not compete with the first load.
- Handles **page loads only** (`navigate` requests): network first (with navigation preload), the saved offline page only when the network fails. Every other request (data, images, API, studio) goes to the network untouched, so it never serves stale content.
- Keeps one cache, `offline-v1`: the `/offline` page plus the scripts, styles, fonts and textures it references. It refreshes that copy when it activates and once per browser session (the page asks it to), so content edits reach the saved copy.
- `/sw.js` is served with `Cache-Control: no-cache` so a new version is picked up on the next visit.

### Connection check

- The browser's `offline` event, or a failed check, means offline. The `online` event alone is not trusted: the page confirms with a request to `/api/ping` (204, no body, no database).
- While offline it checks again after 3, 5, then every 10 seconds. The `online` event and the `TRY AGAIN` button check at once.
- A check that gets any answer within 4 seconds means online.

### Without JavaScript

The saved copy may never hydrate: there's no network, and in development React also waits for the dev server's live-reload connection. So the page must not depend on React to look or behave right:

- The server HTML is the finished page. Every entrance (text, pill, monogram, drawing) is a CSS animation that plays from the HTML; nothing starts hidden waiting for JavaScript. The monogram is the static mark, not the animated one.
- A small inline script (`ConnectionFallback`) checks `/api/ping` after 3 seconds, every 10 seconds, on the `online` event and on `TRY AGAIN`, and reloads the address the visitor asked for (or `/` from `/offline`) once the site answers. It stands down as soon as React runs (`data-connection-live` on `<html>`).
- Before React runs, the footer shows `--:--:--` and `-:--`, the plug doesn't sway and the pill doesn't change its label.

## 3. Content source: database only

| Item                  | Value                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------ |
| Collection / document | `site_screens`, `_id: "offline"`                                                                 |
| Schema                | `src/lib/shared/content/offline-schema.ts` (zod), registered in `SCREEN_SCHEMAS`                 |
| Read path             | `getScreenContent("offline")` in `app/(offline)/offline/page.tsx` and the public layout (notice) |
| Write path            | `PUT /api/studio/screens/offline` (admin session); edited in Content Forge                       |
| Seed                  | `npm run seed:screens` inserts it when missing                                                   |

### Content model

| Field                                                  | Default                                                                                                       | Rules                                                  |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `meta.title` / `meta.description`                      | `You're offline` / short sentence                                                                             | ≤ 70 / ≤ 160                                           |
| `status.offline` / `status.checking` / `status.online` | `NO CONNECTION` / `CHECKING CONNECTION` / `BACK ONLINE`                                                       | ≤ 32 each. Header status beside the dot.               |
| `kicker`                                               | `NETWORK / OFFLINE`                                                                                           | ≤ 40                                                   |
| `heading`                                              | `YOU'RE OFFLINE.`                                                                                             | ≤ 40. A trailing `.` renders in orange.                |
| `body`                                                 | "Looks like the connection dropped. Nothing is lost: this page will bring you back the moment you're online." | ≤ 200                                                  |
| `action.idle` / `action.loading` / `action.success`    | `TRY AGAIN` / `CHECKING...` / `STILL OFFLINE`                                                                 | ≤ 24 each. The status pill's three labels.             |
| `hint`                                                 | "This page checks by itself every few seconds, so there's no need to keep refreshing."                        | ≤ 120                                                  |
| `tips.label`                                           | `QUICK CHECKS`                                                                                                | ≤ 32                                                   |
| `tips.items`                                           | `Turn off airplane mode` · `Check your Wi-Fi or mobile data` · `Restart your router`                          | 1–4 items, ≤ 48 each. Numbered `01`, `02`, `03`.       |
| `illustration.code`                                    | `ERR_INTERNET_DISCONNECTED`                                                                                   | ≤ 32. Mono caption on the drawing.                     |
| `footer.lastChecked` / `footer.nextCheck`              | `LAST CHECKED` / `NEXT CHECK`                                                                                 | ≤ 24 each                                              |
| `announce.online`                                      | `You're back online. Reloading the page.`                                                                     | ≤ 120. Read out politely when the connection returns.  |
| `notice.offline.title` / `notice.offline.body`         | `YOU'RE OFFLINE` / "This page still works. Anything new loads when you're back."                              | ≤ 32 / ≤ 120. The in-page notice.                      |
| `notice.online.title`                                  | `BACK ONLINE`                                                                                                 | ≤ 32                                                   |
| `footer.note` (shared record)                          | `© 2026 ALL RIGHTS RESERVED.`                                                                                 | From `site_screens/shared`, as on maintenance and 404. |
| `assistant.errors.offline` (assistant record)          | "I can't reach the server right now. You look offline; ask again once you're back."                           | ≤ 140                                                  |

## 4. Layout

```
┌──────────────────────────────────────────────────────────────┐
│ [MM.]                                      ● NO CONNECTION   │
│                                                              │
│  NETWORK / OFFLINE                  ┌ ERR_INTERNET_DISCONN ┐ │
│  YOU'RE OFFLINE.                    │  ~~~cable~~[plug] ⚡ [▯▯]│ │
│  body copy                          │      (wall socket)    │ │
│  ( ⟳ TRY AGAIN )  hint              └ crop marks ───────────┘ │
│  QUICK CHECKS 01 … 02 … 03 …                                 │
│──────────────────────────────────────────────────────────────│
│ LAST CHECKED 10:42:07 │ NEXT CHECK 0:05 ▬▬▬  │ © 2026 …      │
└──────────────────────────────────────────────────────────────┘
```

- `lg` and up: text in columns 1–6, the drawing in columns 8–12.
- Below `lg`: the drawing sits above the kicker at a smaller size; the quick checks hide on short phones (height ≤ 720px). Nothing scrolls at 360×640 or above.
- Background: the faint 12-column rules and one soft signal glow, top-left (maintenance has it bottom-right, 404 top-right).

### The drawing

An ink line drawing in a framed plate with crop marks:

- a **cable** that curls in from the left with one loop and ends in a **plug** with two prongs;
- a **wall socket** on the right (a square plate, two slots);
- in the gap between them, a dashed construction line and one small **orange spark**, the single orange in the drawing;
- a halftone patch under the plug for depth (no shadows);
- the `illustration.code` caption in mono above the plate, with a registration crosshair.

## 5. Motion

| Element        | Motion                                                                                                                                                             | Reduced motion             |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------- |
| Text column    | Ink reveal on load (mask wipe, 0.14s stagger), the pill and checks rise in after. CSS, so it plays from the server HTML                                            | Shown at once              |
| Drawing, enter | The cable wipes in from the left (1.2s), the plug drops onto its end, the socket slides in, the spark pops last. CSS, so it plays from the server HTML             | Shown at once              |
| Drawing, idle  | The plug sways a few degrees on its cable; the spark flickers                                                                                                      | Still                      |
| Each check     | The plug reaches toward the socket and springs back (it "tries")                                                                                                   | Still                      |
| Back online    | The plug slides into the socket, the spark goes out, three short ink ticks flash around the socket; the status dot stops pulsing and the label reads `BACK ONLINE` | Label and status only      |
| Next check     | The footer's orange line fills until the next check                                                                                                                | Updates without tweening   |
| Notice         | Slides up from below the edge and fades; on `BACK ONLINE` it waits 2.5s, then slides back down                                                                     | Appears and leaves at once |

## 6. Accessibility

- `h1` is the heading. The drawing is decorative (`aria-hidden`).
- The header status is a polite live region; going back online is announced with `announce.online` before the reload.
- `TRY AGAIN` is a real button. The page works without JavaScript: the server HTML shows everything, and the inline fallback keeps checking (§2).
- The notice is a `role="status"` region; it never takes focus and never blocks the page.

## 7. Acceptance criteria

1. With the site visited once, switching the network off and reloading `/` shows this screen at `/` (not the browser's page).
2. Switching the network back on returns the visitor to the page they asked for within about 10 seconds, without touching anything.
3. `TRY AGAIN` while still offline shows `CHECKING...`, then `STILL OFFLINE`, and the plug reaches and springs back.
4. Dropping the connection while reading the home page shows the notice bottom-left; restoring it shows `BACK ONLINE`, then the notice leaves.
5. Asking the chat bot while offline gets the offline line.
6. `/offline` opened while online ends on `/`.
7. Changing any field in Content Forge shows on the next online visit (the saved copy refreshes once per session).
8. With JavaScript off, `/offline` shows the full page: heading, body, pill, drawing and footer.
9. With the network cut in development (where React can't start), switching it back on reloads the page within a few seconds.
10. No horizontal or vertical scroll at 1440×900, 1280×720, 1024×768, 390×667, 375×812 or 360×640.
