# Progress

## 2026-11-22: Foundation

Done:

- [x] Linked the GitHub repo `mohamed-musamil-s/MM-Portfolio` as `origin`
- [x] Set up Next.js 16.4 + TypeScript (App Router, `src/`, ESLint, no Tailwind)
- [x] MongoDB Atlas client for database `mm-portfolio`, with connection-state logging and indexes
- [x] Database-backed sessions: signed `HttpOnly` / `Secure` / `SameSite=Strict` cookie, timing-safe credential check
- [x] Brute-force lockout on login (per IP and global)
- [x] `/studio/**` protected in two layers: proxy (302) and a server guard
- [x] `/studio/login` page: functional and unstyled, as requested
- [x] Placeholder routes: `/maintenance`, `/404`, studio modules
- [x] Unknown routes redirect with 302 to `/404`
- [x] Centralized pino logging, `withApi` wrapper, standard response helpers, `onRequestError` sink
- [x] Docs: architecture, auth-security, logging, features, progress

Verified against a production build (`next start`), without a database:

| Request                                           | Result                          |
| ------------------------------------------------- | ------------------------------- |
| `/`                                               | 302 to `/maintenance`           |
| `/maintenance`                                    | 200                             |
| `/404`                                            | 404                             |
| `/does/not/exist`                                 | 302 to `/404`                   |
| `/studio`, `/studio/dashboard`, `/studio/unknown` | 302 to `/studio/login?next=...` |
| a forged cookie                                   | 302 to login, cookie cleared    |
| `/studio/login`                                   | 200                             |
| `/api/nope`                                       | JSON 404                        |
| cross-origin login                                | 403                             |
| login and health with no `MONGODB_URI`            | logged 500 with `requestId`     |

## 2026-11-22: Verified against MongoDB Atlas

The Atlas database already had `sessions` and `auth_attempts` collections. Their TTL indexes are named `session_ttl` and `attempt_ttl`, so `db/indexes.ts` now uses those names; a different name for the same index makes MongoDB raise `IndexOptionsConflict`. No existing data or indexes were changed. The `users` and `user` collections are not used by this app.

Verified with a production build (`next start`) connected to Atlas:

| Check                                                    | Result                                                              |
| -------------------------------------------------------- | ------------------------------------------------------------------- |
| `GET /api/health`                                        | 200, database up                                                    |
| Boot logs                                                | connecting, connected, server state changes, indexes ensured        |
| Wrong code, wrong email                                  | 401                                                                 |
| Empty body                                               | 400                                                                 |
| 5 failures from one IP                                   | locked; correct credentials then get 429 with `Retry-After: 900`    |
| Correct login                                            | 200; cookie is `Secure; HttpOnly; SameSite=strict`, expires in 12 h |
| Session row in `sessions`                                | stores only the token hash                                          |
| All 6 studio pages with the session                      | 200                                                                 |
| `/studio`                                                | 302 to `/studio/dashboard`                                          |
| `/studio/login` while signed in                          | redirect to dashboard                                               |
| Logout                                                   | 200; cookie cleared, row deleted                                    |
| Old cookie after logout                                  | rejected by the server guard, redirect to login                     |
| Browser: login form, then `?next=` target, then sign out | works                                                               |
| Server errors during the run                             | none                                                                |

## 2026-11-22: Public design system spec

- [x] `docs/STYLE.md` written from the `Gemini_MM.png` poster. It covers the public portfolio only.
- Colors measured from the poster: the paper is `#F7F5E9`, the ink is pure black. The brief's tokens (`#F4F3EE` paper, `#0A0A0A` ink) are kept, and every text pairing reaches WCAG AAA (at least 11:1).
- Display font is Inter Tight, not a condensed face, because the poster's headline is a regular-width grotesque. The "Musamil" wordmark will be a traced SVG asset.
- Nothing is implemented in CSS or components yet. The `/studio` design system (`ADMIN_STYLE.md`) is still to be defined.

## 2026-11-22: Tailwind CSS adopted

- [x] Installed Tailwind CSS 4.3, plus `tailwind-variants`, `tailwind-merge`, `clsx`, Prettier and `prettier-plugin-tailwindcss`.
- [x] `src/app/globals.css` holds the public tokens from STYLE.md. They are scoped to `[data-surface="public"]`, and Tailwind's default palette is turned off.
- [x] `cn()` helper added.
- [x] STYLE.md rewritten so every rule names its Tailwind classes. All 40 classes the spec uses were checked to compile with Tailwind 4.3.
- [x] ADMIN_STYLE.md records the Tailwind decision.
- Side effect: Tailwind's reset (Preflight) now removes the browser's default heading sizes and margins, so the current unstyled placeholder pages look plainer. No page uses the design tokens yet.

## 2026-11-22: Animation engine and core UI primitives

- [x] Installed the motion stack: `motion`, `gsap` + `@gsap/react`, `lenis`, `animejs`, `three` + `@react-three/fiber` + `@react-three/drei`, and `radix-ui`. GSAP is free but uses its own license, not an open-source one.
- [x] `src/lib/motion` holds the motion tokens (portfolio and studio), the pure action state machine, and the GSAP and anime.js setup.
- [x] `src/hooks` holds the shared hooks: `useMotionTheme`, `useActionRunner`, `useMagnetic` and `useParallax`.
- [x] `src/components/ui` holds `MotionProvider`, `MagicIcon` (6 icons, 6 states) and `ActionButton` (6 methods, 2 variants).
- [x] Provisional studio tokens added to `globals.css` and ADMIN_STYLE.md, so the studio variant works.
- [x] STYLE.md §6.1 and §7 updated: buttons are `ActionButton`, and the motion rules now allow parallax, Lenis, springs and the WebGL canvas, with guardrails.
- [x] Checked both themes in the in-app browser on a temporary page, since removed. See ANIMATION_UI.md §13 for what was and wasn't verified.
- Not built yet: the WebGL halftone canvas and kinetic typography, which wait for the public pages. None of the new components is mounted on a real page yet.

## 2026-11-22: `/maintenance` screen

- [x] Business spec at `docs/screens/MAINTENANCE_BUSINESS.md`.
- [x] **All content is in the database:** the new `site_screens` collection holds the `maintenance` document, validated by a zod schema.
  - It's seeded with `npm run seed:screens`.
  - The admin API (`GET`/`PUT /api/studio/screens/:slug`) requires a session, and saves use a version check.
  - The admin UI comes later.
- [x] Page structure: the `(public)` route group with `PublicShell` (fonts, surface, MotionProvider with Lenis, grain).
- [x] New reusable pieces:
  - motion components: InkReveal, InkRule, ParallaxLayer, CalibrationRig, RegistrationMark, XMark, CropMarks;
  - hooks: useCountdown, usePointerParallax;
  - a new MagicIcon icon, `calibrate`.
- [x] Image paths come from the database. Each file is checked on every request, with SVG or halftone fallbacks until it exists.
- [x] Checked in the browser on a production build, at desktop 1440×900 and mobile 375×812:
  - layout and motion;
  - the countdown ticks, and its screen-reader label reads correctly;
  - no horizontal overflow on mobile.
- [x] Admin API checked: 401, 404, 200 (edit appears on the page), 409, 400 (with the failing fields), 403. The original content was restored afterwards.
- Not verified: the reduced-motion behaviour (it couldn't be emulated in the test browser) and the copy with your real image files, which don't exist yet.

## 2026-11-22: `/maintenance` redesign (image column removed)

- [x] New layout:
  - hero with an oversized indented headline (leaning with scroll velocity), rule, body, and an ink ticker band;
  - a countdown instrument with giant numerals and a calibration ruler for the window;
  - the pillars as full-width index rows with an ink-flood hover;
  - a footer with a bleeding brush wordmark.
- [x] New reusable pieces: `Marquee`, `VelocitySkew` and `useScrollVelocity`.
- [x] Removed for this screen: the portrait, grid plate and stamp (components, schema fields and `assets.ts`).
- [x] Database migration: `$unset` of `content.images` and `content.stamp` on the `maintenance` document (version 4 → 5). Other content was kept as it was.
- [x] Fixed: the countdown digits spilled outside their mask at display size; the mask is now a fixed 1em.
- [x] Checked on a production build at 1440×900 and 375×812:
  - no horizontal overflow;
  - the screen-reader texts are correct (headline, ticker announced once, timer label);
  - the row hover inverts the row.

## 2026-11-22: `/maintenance` as a single viewport + generic content

- [x] One screen, no scrolling: the content column on the left, an ink panel with the animated `BuildScene` on the right. On phones the panel is a top band.
- [x] Height-aware sizing (≤820px laptops, ≤720px phones). Zero overflow verified at 1440×900, 1280×720, 1024×768, 375×812, 390×667 and 360×640.
- [x] **Personal details removed** from all visible content:
  - in the database: brand label, wordmark, `EST.` line, body, meta description and footer note (version 5 → 6, targeted `$set`);
  - in the seed defaults;
  - in the root `<title>` and description.

  The internal identifiers (database name `mm-portfolio`, token issuer, log app name) were left alone: visitors never see them, and renaming the database would disconnect the existing data.

- [x] Fixed: the short-screen Tailwind classes were built from a template string, so Tailwind never generated them; they're now written out in full.
- Note: the in-app browser throttles animation frames while it's unfocused, so screenshots sometimes catch the wireframe before it has drawn in. It draws normally in a visible tab.

## 2026-11-22: Clean layout with one signal colour

- [x] **Signal orange `#E8480F`** is the single accent: token `--signal`, Tailwind `signal`. Its contrast is 3.5:1 on ivory, so it's for graphics and large type only. STYLE.md §2.5 lists exactly where it may appear.
- [x] `/maintenance` restyled to match the clean reference:
  - ivory canvas, faint column rules and a soft orange glow;
  - logo tile and status beacon;
  - headline with an orange full stop, and a clean countdown;
  - full-width ruler with an orange elapsed line and now dot;
  - three pillar columns with an orange hover rule;
  - a light line illustration on the right with an orange cursor.
- [x] Removed from this screen: the ink panel, ticker band, crosshair frame, corner calibration rig and big brush wordmark. The components are kept for reuse.
- [x] Still generic content, with no personal details. The reference's email address was deliberately not added.
- [x] Zero overflow verified at 1440×900, 1280×720, 1024×768, 375×812, 390×667 and 360×640.

## 2026-11-22: Essentials, live check and the maintenance flag

- [x] Content trimmed:
  - the kicker is now `SYSTEM UPGRADE`, the countdown label `ETA`, and the body one or two sentences;
  - removed the pillars, mottos, `EST.` line and countdown prefix (DB migrated, version 6 → 7);
  - the schema now enforces short lengths.
- [x] **Maintenance flag** in `site_settings`, controlled only through the admin API (no admin UI, as requested):
  - the proxy routes `/` ↔ `/maintenance` from it;
  - `/api/status` exposes it publicly.
- [x] **Live check:**
  - the page polls every 60s, showing LAST CHECKED (local time) and NEXT CHECK (countdown with an orange progress line);
  - it redirects to `/` once the flag is off;
  - verified end to end, and the flag was restored to ON afterwards.
- [x] Footer rebuilt as three spaced columns; the illustration simplified (no gears, scanline, rings or dimension lines).
- [x] Screenshots in `docs/screens/maintenance/`.
- Known gap: with the flag OFF, `/` shows the 404 placeholder until the portfolio home is built.

## 2026-11-22: Check again + halftone sphere

- [x] **CHECK AGAIN** button (solid ink pill, like the reference) with a hint beside it. It runs the live check immediately and restarts the 60s timer.
  - Verified: loading → success, the sync icon animates, LAST CHECKED updated, NEXT CHECK reset to 1:00.
  - Its label and hint come from the DB (version 7 → 8).
- [x] New `ActionButton tone="solid"` variant, available app-wide.
- [x] Live-check state is shared through `LiveCheckProvider`; `useLiveCheck` gained `checkNow()`.
- [x] The right side was replaced with the **halftone sphere** (canvas dot-screen globe, orange meridian, pointer-lit light); the wireframe `BuildScene` was removed.
- [x] Zero overflow at 1440×900, 1280×720, 1024×768, 375×812, 390×667 and 360×640. Short phones drop the body and hint.

## 2026-11-22: Maintenance film

- [x] The right side is now a **continuous "movie" maintenance illustration**: one GSAP timeline with a camera dolly and push-in, and an orange cursor as the actor through manage → construct → content → redesign → upgrade. It dissolves and loops. Film-style subtitles from the DB, never two at once (verified by sampling).
  - It replaced the halftone sphere and an interim step carousel.
  - DB: `content.illustration` steps and version tags (version 8 → 9).
- [x] The Check again pill no longer moves on hover (magnetism is off for solid pills; verified, no transform on hover).
- [x] Fixed: square line caps painted a dot on undrawn paths, so the film now uses butt caps.
- [x] Zero overflow at 1440×900, 1280×720 and 1024×768. The phone layout is unchanged (the film is desktop-only).

## 2026-11-23: Hero Check again, 3D stage, 404, cursor and monogram

- [x] **CHECK AGAIN is now a hero action** (`HeroActionButton`): breathing halo, sheen, reticle brackets, magnetic hover with a two-layer orange wipe, press detent and shockwave, `CHECKING STATUS...` with a comet ring, `STILL UPGRADING` with a check, ray burst and settle. Labels from the DB (`liveCheck.checkingLabel`, `checkedLabel`; version 9 → 10). Verified idle → loading → success → idle by sampling.
- [x] **3D-look right side** (`DepthStage`): the film now plays on an extruded CSS 3D slab with a cube, gear, orb and version chip at different depths. Leans to the pointer, drifts, and runs a lift + scan + pulse sequence on every status check.
- [x] **404 screen** (`site_screens/not-found`, new): Error 404 display, Page Not Found, return button, 10s countdown ring with pause, progress line, auto-redirect to `/`. `/abc` → 302 → `/404` (status 404, title from the DB). Pause holds the count; the redirect lands on `/maintenance` while the flag is on.
- [x] **Custom cursor** in signal orange on all public pages (fine pointers only).
- [x] **"MM." monogram**: shared geometry, `<Monogram />`, four SVG files (`npm run brand:assets`) and [brand/LOGO.md](brand/LOGO.md) with generation prompts. Replaces the letter tile in the header (`brand.wordmark` removed; version 10 → 11).
- [x] Fixed: tailwind-merge dropped custom font sizes (`text-h3`) next to text colours (`text-paper`). `cn()` and `tv()` now use a merger that knows the type scale.
- [x] Zero overflow for `/maintenance` and `/404` at 1440×900, 1280×720, 1024×768, 390×667, 375×812 and 360×640.
- [ ] Not verified: reduced-motion behaviour (can't be emulated in the test browser).

## 2026-11-23: Check again back to a small, clean pill

- [x] Replaced the oversized hero button with `StatusPillButton`: a 48px ink pill with a label-size font. Hover only dims the fill; no hover movement, magnetic pull, orange corner brackets, halo, sheen or shockwaves. The status labels still change (`CHECKING STATUS...` → `STILL UPGRADING`). Verified: no transform on hover, label sequence by sampling, zero overflow at 1440×900, 1280×720 and 360×640.

## 2026-11-23: Animated logo (slice split)

- [x] `AnimatedMonogram` in the headers of `/maintenance` and the 404 page. Intro: each M arrives as five horizontal slices from alternating sides, the letters snap together along their diagonal cut with an orange flash, then the full stop pops in. Hover: the letters split along the cut with an orange line between them. Verified by sampling transforms through the intro and on hover; after the intro the slices are replaced by whole paths.

## 2026-11-23: Bigger header logo, no brand label

- [x] The header monogram is larger (32px tall on phones, 40px from `sm`) and stands alone: `PORTFOLIO / STUDIO` is gone from both headers. `content.brand` was removed from both schemas, the seed and MongoDB (maintenance v12, not-found v2). Verified zero overflow at 1440×900, 1280×720 and 360×640.

## 2026-11-23: Studio design system + two-step login

- [x] **docs/ADMIN_STYLE.md v1.0**: slate neutrals + one blue accent, Inter, 4px grid, light/dark from the OS, shadcn/ui token names. Replaced the provisional studio tokens (`ActionButton studio-action` migrated).
- [x] **shadcn/ui** set up (`components.json`; button, card, input, label, form, alert in `src/components/studio/ui`; recipes converted to the project `tv()`). Added react-hook-form, @hookform/resolvers, lucide-react. The CLI also installed an unrelated npm package called `cn` because of the utils alias; it was removed and the imports point to `@/lib/shared/cn`.
- [x] **StudioShell** (`src/app/studio/layout.tsx`) wraps every studio route.
- [x] **/studio/login** is a two-step flow: email (`POST /api/auth/initiate-login`, 10-minute challenge cookie, same answer for every valid email) → access code (`POST /api/auth/login`, now requires the challenge). Content from `site_screens/studio-login` (new).
- [x] Verified in the browser (light and dark): field validation, step change, wrong code (alert, stays on step 2, field cleared and refocused), Change email (prefilled), correct code → `/studio/dashboard`, signed-in visit redirects. API: 400 / 403 / 200 + cookie / 400 `challenge_expired` by curl. No scroll at 375×667.

## 2026-11-23: Studio login redesign (split screen)

- [x] Replaced the centred card with a **split-screen** layout: an always-dark brand panel (animated aurora, grid, gradient headline, module chips, glass release card) and a clean form column with step pills, a leading-icon email field, an identity row and **shadcn InputOTP** boxes (masked, show/hide, auto-submit on the last digit). Compact aurora band on phones.
- [x] Content model: `steps` and `showcase` added, `stepIndicator` removed, new copy ("Welcome back", "Enter your access code"). `npm run seed:screens -- --force --only=<slug>` replaces one screen.
- [x] The shadcn CLI installed the unrelated `cn` package again; removed, and `components.json` now points `utils` at `@/lib/utils` (re-export) so it won't recur.
- [x] Verified light and dark: wrong code auto-submits, alerts, clears, refocuses the first box; correct code → `/studio/dashboard`. No scroll at 1440×900, 1280×720, 1024×768 and 375×667.

## 2026-11-23: Studio login, light gradient panel + 3D workspace illustration

- [x] Left panel now follows the supplied reference: a light gradient shade (periwinkle / lavender / sky) and a tilted CSS 3D "Studio workspace" illustration (glass window, chart card, line chart, toggle, gauge, floating module pills, shelf and ruler), animated and pointer-leaning.
- [x] The login is **light only** (`data-studio-theme="light"`; the `dark:` variant skips pinned subtrees). Verified with the OS in dark mode: page, inputs and code boxes stay light.
- [x] Content: `showcase.workspace` added, modules now `Releases and feature flags`, `Portfolio content`, `Website analytics`, `Expenses and budget`; the release card was removed (DB version 5).
- [x] Sign-in verified again; no scroll at 1440×900, 1280×720, 1024×768 and 375×667.

## 2026-11-23: Bigger login illustration, no feature text

- [x] The workspace illustration fills the brand panel (square composition sized to the panel; panel widened to `1.45fr` from `xl`).
- [x] No feature names or taglines: the pills are abstract (dot + placeholder bars), and the headline, body and footer are gone from the panel and the phone band. `showcase` now holds only `status` and `workspace` (DB version 6).
- [x] No scroll at 1440×900, 1280×720, 1024×768 and 375×667.

## 2026-11-23: Modern login form + icon "Change email"

- [x] Form restyle: icon tile per step, segmented gradient progress, 48px rounded fields with a soft focus ring, larger code boxes that tint when filled, gradient primary button. Column widened to 420px.
- [x] "Change email" is now a pencil icon button with a shadcn Tooltip (and the same text as its accessible name).
- [x] Fixed: Radix overlays (tooltips) rendered outside the studio scope; `BodyScope` mirrors the surface, light pin and font onto `<body>`, and light pinning now wins on the same element.
- [x] `npm run ui:add -- <name>` wraps the shadcn CLI and removes the stray `cn` package it keeps installing.
- [x] Verified: tooltip (dark bubble), change email → step 1 prefilled, correct code → dashboard; no scroll at 1440×900, 1280×720, 375×667.

## 2026-11-23: New login illustration (labelled widget cluster)

- [x] Replaced the tilted workspace window with a cluster of labelled glass widgets: Overview (visitors, delta, gradient area chart, days), uptime ring, recent activity, auto-sync toggle, secure-session badge. Generic labels from the DB (`showcase.illustration`, version 7), animated and pointer-leaning.
- [x] Fixed: SVG gradient stops ignored CSS variables in the `stopColor` attribute; they're set through `style` now.
- [x] No scroll and no widget outside the panel at 1440×900, 1280×720 and 1024×768.

## 2026-11-23: Bigger login illustration

- [x] The widget cluster now uses the whole brand panel (logo row overlaid instead of stacked), the panel is `1.6fr` from `xl`, and the Overview, uptime and activity cards are larger. About 800px wide at 1440×900 (was about 720px). No scroll at 1440×900, 1280×720 and 1024×768.

## 2026-11-23: Studio shell (sidebar + topbar)

- [x] Spec: docs/components/STUDIO_SHELL_BUSINESS.md (reference video inspected frame by frame).
- [x] Collapsible sidebar (256px / 68px rail, cookie-persisted, Ctrl/Cmd+B, tooltips when collapsed, sliding active pill), mobile Sheet drawer, sticky topbar with breadcrumb and owner chip, sign-out row. Eight new animated MagicIcons. Module pages are "Coming soon" placeholders inside the shell. Shell copy from site_screens/studio-shell (owner name set only in the DB). Studio is light-only.
- [x] Verified: navigation + active state, collapse persists through reload, centred rail icons, tooltip, mobile drawer opens with all six links, next= redirect after login.

## 2026-11-23: Studio shell, modern glass redesign

- [x] Light-only lavender canvas with drifting light fields; floating glass sidebar and topbar; gradient active pill that springs between rows with a light sweep; one hover highlight gliding between rows; staggered row entrance; press feedback; animated breadcrumb; owner chip with a rotating gradient ring and live dot; blur/slide page transitions; animated placeholder (flowing border, orbiting ring, shimmering badge, pulsing rows).
- [x] Installed `tw-animate-css`, so shadcn's Sheet/Tooltip enter and exit animations now run.
- [x] Verified: navigation and breadcrumb, gliding hover, collapse, mobile drawer slides in and closes after choosing a page, sign-out → `/studio/login` and protected pages redirect afterwards; no horizontal scroll.

## 2026-11-23: Studio shell v1.2 (flush, click-only motion)

- [x] Researched current admin sidebar/topbar practice; built an original design: flush full-height sidebar and full-width topbar with edge shades (no rounded floating panels), 22px icons in 40px icon wells, sliding edge accent bar, title + group + date chip + owner in the topbar, static porcelain canvas.
- [x] Motion only on first load and on click (ripple, press, bar slide, icon-well pop, title roll, page slide); hover is colour only; no loops (verified: 0 running animations after load and after a click settles). Entrances use shadcn / tw-animate-css.
- [x] `brand.tagline` added (DB version 3). Verified navigation, collapse (icons centred), mobile, no horizontal scroll.

## 2026-11-23: Studio sidebar v1.3 (compact, search, site status)

- [x] Smaller overall: 248px / 68px, 40px rows, 32px icon wells with 18px icons, 64px header and topbar, smaller logo.
- [x] Menu search (Ctrl/⌘ K, live filter, Enter opens the first match, Esc clears, empty state) and a site status card reading the real maintenance flag with a "View site" link. New content: `search`, `siteStatus` (DB version 5); `warning` token for the amber dot.
- [x] Verified: filter ("an" → Content Management, Analytics), "chat" + Enter → /studio/chat, no-match message, status shows "Maintenance mode".

## 2026-11-23: Clean topbar with account menu

- [x] Topbar simplified: one-line breadcrumb (group / page), date with a calendar icon, and an account menu (shadcn DropdownMenu) with who is signed in, View site and Sign out. `actions.accountMenu` added (DB version 6).
- [x] Verified: menu opens with the right items, Sign out from the menu → /studio/login and protected pages redirect, phone topbar (menu, page name, avatar), no horizontal scroll.

## 2026-11-23: Module names and Content Forge

- [x] Modules renamed (DB and seed): Mission Control, Launchpad, Content Forge, Resume Lab, Inbox, Pulse.
- [x] Content Forge (`/studio/content`, [spec](components/CONTENT_FORGE_BUSINESS.md)): form generated from the stored content, field search, section chips, sticky save bar with Ctrl/⌘ S, plain-language validation messages, version-conflict banner, site-mode switch. Lists portfolio screens only (Maintenance page, 404 page); studio screens are not edited there.
- [x] Verified: edit → save → live on /maintenance; empty field → field error; value restored.

## 2026-11-23: Modern content fields and app icons

- [x] Content Forge fields redesigned: filled tiles with type icons, accent focus ring, inline errors with an icon, per-field `Edited` marker with undo, numbered list rows, section headers with field counts. New copy in `editor` (DB version 11).
- [x] App icons from the monogram (`npm run brand:icons`): favicon.ico (16/32/48), icon.svg, apple-icon.png, manifest icons 192/512 and a maskable 512; `src/app/manifest.ts`. Verified the `<link>` tags and that the manifest and icons are served.

## 2026-11-23: Shared content (one field for repeated text)

- [x] Checked all portfolio content for repeated values: only the footer note ("© 2026 ALL RIGHTS RESERVED.") was stored twice (maintenance and 404). It now lives once in a new `shared` record (`site_screens/shared`, `shared-schema.ts`); both pages read it. Removed `footer` from the maintenance and 404 records (DB versions 18 and 3).
- [x] Content Forge lists "Shared content" first. Verified: one save changed the footer on /maintenance and /404; value restored.

## 2026-11-23: Content Forge in three columns with live preview

- [x] Left: screens list with a hide toggle (icon strip with tooltips). Centre: fields. Right: the real page in a scaled frame showing unsaved drafts live, desktop/mobile switch, and an outline on every place the focused field's text appears ("Shown in n places").
- [x] `/preview/<slug>`: signed-in only, same-origin framing only (`X-Frame-Options: SAMEORIGIN` there, `DENY` elsewhere); screens run in preview mode (no 404 redirect, no status polling). Copy in `editor.previewPanel` (DB version 13).

## 2026-11-23: 100vh admin frame, full-height preview

- [x] Studio shell is a fixed 100vh frame; only the page area scrolls.
- [x] Content Forge from 1280px: three full-height columns that scroll independently; the preview stage fills its column. New default view "Fit to panel" fills the stage; Desktop and Mobile are centred and scaled to fit (`editor.previewPanel.fit`, DB version 14).

## 2026-11-23: Content Forge on phones

- [x] Screens as a sideways row of chips; no hide toggle on mobile; sticky Edit / Preview switch below 1280px; Fit preview shows the phone layout on phones (`editor.previewPanel.editTab` / `previewTab`, DB version 15). Verified at 375×812 (no sideways scroll) and 1440×900 (unchanged).

## 2026-11-23: Deployment setup

- [x] Branches `develop` (Vercel Preview) and `go-live` (Production); other branches never deploy (`vercel.json` `git.deploymentEnabled` + `scripts/vercel-ignore-build.mjs`). Guide: [deployment.md](deployment.md).
- [x] Env split: `.env.development` (local dev) and `.env.production` (local production build), both gitignored, own database (`mm-portfolio-prod`) and own session secret for production; templates `.env.*.example` committed; Vercel values set per environment in the dashboard.
- [x] API security: CORS gate in the proxy, central write checks (same-origin, JSON, 256 KB), `withStudioApi` session guard, one error envelope with `details`, `no-store` on all API responses, extra security headers (CSP base, HSTS, COOP). Verified with curl: 403 cross-origin preflight/write, 401 without session, 415, 413, 400.

## 2026-11-23: First deployment (Vercel project md-musamil)

- [x] Production branch set to `go-live` (Vercel had picked `develop`, the GitHub default). 12 environment variables (6 Production, 6 Preview). Production database `mm-portfolio-prod` filled with a copy of the development content.
- [x] `go-live` deployed to Production: https://md-musamil.vercel.app. Verified: `/api/health` database up, `/` → `/maintenance` with live content, unknown pages → 404, studio redirects to login, security headers present, cross-origin write 403, favicon served.
- [x] `develop` deployed to Preview (protected by Vercel Authentication); `/api/health` database up. The build guard cancelled the two `develop`-as-production attempts, as designed.

## 2026-11-23: Name splash

- New screen `site_screens/splash` ([spec](screens/SPLASH_BUSINESS.md)), redesigned on 2026-11-25 from the three reference videos (`docs/reference/splash-1..3.mp4`) into a 33-second showreel: hook (the full name shrinks letter by letter into "MM."), loading counter, colour floods, a browser window built with a dragged card, a terminal deploying to a live card, a dot matrix (wave, halftone sphere, monogram), a skills node graph, stacked statements, and a new end card. It ends with the logo flying into the page's navbar.
- Every style is computed from time (`src/components/splash/splash-timeline.ts`); springs and expo easing in `src/lib/shared/motion/time-easing.ts`; the dot matrix, pulses and orbit are drawn on one canvas.
- Plays on every visit to `/` only (not other pages, no studio preview). Skip intro pill, Esc, or the call to action open the page; off for reduced motion. While maintenance is on, `/` moves on to `/maintenance` underneath the splash (the proxy no longer redirects `/`).
- Words editable in Content Forge (no live preview for this screen).

## 2026-11-26: Home — navbar and hero

- New screen `site_screens/home` ([spec](screens/HOME_BUSINESS.md)), editable in Content Forge.
- Navbar (`src/components/home/SiteNav.tsx`): monogram left (the splash lands its logo on it), floating glass pill of links with a sliding ink highlight, availability chip, magnetic call to action; hides on scroll down, returns on scroll up, condenses past the top; full-screen phone menu (Esc, focus trap, focus returns).
- Hero (`src/components/home/Hero.tsx`), redesigned the same day for a clean, non-overlapping layout: statement, brush signature, intro and calls to action on the left; a framed halftone sphere with its tags on the right; facts along the bottom. 200svh section with a sticky stage: each layer moves at its own scroll speed, the stage shrinks into a card on ink; pointer depth on the sphere; velocity skew; an ink velocity marquee under it.
- Later the same day the home was redesigned after the previous portfolio (`mm.s-portfolio`): name in Archivo expanded with the Zen Dots "M" glyph, ink portrait (`public/portraits/hero-portrait.svg`), stats rail counting up, pill buttons, glass capsule navbar with the name beside the monogram.
- Navbar restyled: slash-separated labels with a letter-roll hover and an orange dot; transparent at the top, a blurred paper bar when it returns on scroll up.
- Entrances wait for the splash to start leaving (`useIntroReady`, `src/components/splash/splash-state.ts`).

## 2026-11-26: The full portfolio page

- The home page now has every section under the hero: About, Experience, Skills, Work, Recognition, Contact and the footer ([spec](screens/HOME_BUSINESS.md) §6), in `src/components/home/`.
- Content was filled from the previous portfolio's copy and the profile PDF (dev DB only); schema in `home-sections-schema.ts`; generic seed defaults.
- Assets from the previous site: `public/portfolio/icons`, `logos`, `projects`.
- Navbar anchors scroll smoothly (Lenis `anchors`).

## 2026-11-26: Contact form, messages backend and the new footer

- The Contact section has a form; messages are stored in `contact_conversations` for the studio's chat module ([feature](features/CONTACT_MESSAGES.md)). Backend APIs are done; the chat module UI is not.
- The send button is in the site's own pill style; its impact and full-screen celebration (`src/lib/motion/impact-fx.ts`) take their beats from the Sakuga VFX reference, drawn our own way.
- The footer is redesigned: live local clock, massive quote, three columns, the name as a full-width wordmark ([spec](screens/HOME_BUSINESS.md) §6.7).
- Dev DB: home content has `contact.form` and the new footer fields.

## 2026-11-26: Education section, new About, Contact and footer

- Education is its own section (`education` in the home content), between Experience and Skills, with its own navbar and footer link; Recognition keeps the awards and kind words. Headers renumbered 01–07.
- About is a pinned kinetic story (statement, facts, road scrubber); Contact tells the form as a chat (`form.prompts`); the footer is a curtain the page lifts off.
- The navbar's current-section pill is now worked out from the scroll position.
- Dev DB migrated (education section, header numbers, nav and footer links, chat prompts).

## 2026-11-27: Studio modules: Mission Control, Launchpad, Inbox; Content Forge tabs

- Pinned About and Skills show their title alone first, then start their animation.
- Launchpad shows or hides portfolio sections (`site_settings` `sections`, `/api/studio/settings/sections`); the home page drops hidden sections and their navbar and footer links. It also carries the site mode switch.
- Inbox lists every contact conversation (search, All / Unread / Archived), opens a thread, marks read / unread, archives and restores, and replies by email (mailto) until studio replies exist.
- Mission Control: site status, unread messages, sections showing, content version, shortcuts, recent messages.
- Content Forge shows the home page's sections one at a time as tabs.
- Dev DB: studio-shell has the new `inbox`, `launchpad`, `missionControl` and `editor.allSections` copy.

## 2026-11-27: Content Forge section entries, Launchpad version control, Pulse

- Content Forge lists each home section as its own entry (Page details, Navbar, Hero, About … Footer).
- Launchpad keeps every screen save as a version (`site_screen_versions`, newest 50 per screen) and restores any of them as a new version.
- Pulse reads Vercel Web Analytics: preview data locally and on dev, production data on production. `<Analytics />` collects visits on the public pages.
- Dev DB: studio-shell has `editor.sections`, `launchpad.versions` and `pulse`.

## 2026-12-01: Maintenance film follows the reference reel

- The maintenance film is rebuilt to follow the reference film scene by scene: the version with a painted counter, "Hi" with the dot as its tittle, the step scenes (settings card, eight dots, wordmark, mark on guides, dense dot field with a counter), a halftone portrait finale and a signature card. 4:5 card (changed from 9:16 the same day), type in container units.
- Dev DB: maintenance `illustration` has `opening`, `intro`, `kicker`, `portrait`, `closing`, `signature`, and the step labels are in sentence case (version 19).
- [x] Production: the maintenance content needs those `illustration` fields (same as the seed, with the real name and tags in `signature`), or /maintenance fails validation.

## 2026-12-01: Email links copy the address

- The contact email and any `mailto:` footer link also copy the address and show "Email copied" for a moment, because on a Mac without Apple Mail set up a `mailto:` click does nothing.
- Dev DB: home `contact.emailCopied` (version 12).
- [x] Production: the home content needs `contact.emailCopied` ("Email copied"), or the home page fails validation. Same as the seed.

- [x] 2026-12-04: production database brought up to date with development. `site_screens` only: inserted `splash`, `home`, `assistant`, `offline`; updated `maintenance` (illustration) and `studio-shell` (owner role, modules, editor, inbox, launchpad, missionControl, pulse), each with its previous version kept in `site_screen_versions`. Every production screen validates against its schema. `site_settings` (maintenance on, section visibility) and all other collections untouched. A backup of the previous production `site_screens` is kept locally outside the repo.

- [x] 2026-12-05: the studio admin moved from `ADMIN_EMAIL` / `ADMIN_ACCESS_CODE` to the database (`admin_users`: email + scrypt hash of the code, `codeBoxes` for the login page). Set with `npm run admin:set` / `admin:set:prod`. Development database migrated and checked through the login API (wrong code and unknown email 401, right code 200, 4 boxes). The variables are gone from `.env.development`, `.env.local` and both templates. Spec: [auth-security.md](auth-security.md).

- [x] 2026-12-05: Data Atlas, the studio Database module (`/studio/database`, [spec](screens/STUDIO_DATABASE_BUSINESS.md)): connection card (cluster host, database, server version, ping, totals), collections with counts and sizes, documents newest first (20 per page) as foldable value trees with Copy JSON. Read only; values of keys ending in hash/token/secret/password (and `accessCode`) are replaced on the server. Development `studio-shell` updated to version 38 (`modules.database`, `database`, `database` in the Tools group). Checked signed in.
- [x] 2026-12-05: Data Atlas 1.1 ([spec](screens/STUDIO_DATABASE_BUSINESS.md) §3–4): new workbench layout (slim status strip, collections rail with share bars, explorer panel), table view by default with a document drawer (the card list stays as the Documents view), search across text fields, up to 5 typed filters (is / is not / contains / greater / less / after / before / exists / is missing) shown as chips, sort by any field, all kept in the address. Fields come from the newest 200 documents; hidden fields can't be searched, filtered or sorted on. While data loads the centre of the right box shows an animated database stack with "Loading documents…". Development `studio-shell` updated to versions 39 and 40 (`database.explore` with `loading`, `database.errors.query`). Checked signed in: filters, search, date and number conditions, sort, chips, Clear all, back button, drawer, hidden-field guard.
- [x] 2026-12-05: Data Atlas 1.2, editing ([spec](screens/STUDIO_DATABASE_BUSINESS.md) §5): Edit in the document drawer (and in the Documents view) opens the stored document as Extended JSON; Save writes it back through `PUT /api/studio/database/document` (admin session, same origin). The server refuses `site_screens`, `site_screen_versions`, `site_settings`, `admin_users`, `sessions` and `auth_attempts` (lock in the rail, note in the drawer), a changed `_id`, any change to a hidden field (stored value kept), a new hidden-looking field, and saves after the document changed (sha-256 stamp). Header badge is now "Live data"; module description "Browse and edit…". Development `studio-shell` version 41 (`database.badge` replaces `readOnly`, `database.edit`, `modules.database.description`). Checked on development: edit and save from the drawer and with Cmd/Ctrl+S, every refusal, the stored `ipHash` and dates intact; the test edit was reverted.
- [x] 2026-12-05: Data Atlas 1.3, delete ([spec](screens/STUDIO_DATABASE_BUSINESS.md) §5): Delete in the document drawer asks first (inline, "Delete this document?"), then `DELETE /api/studio/database/document` keeps a full copy in the new `deleted_documents` collection (read-only in Data Atlas) and removes the document. Same read-only collections as editing. Development `studio-shell` version 42 (`database.edit.delete`, `deleting`, `deleted`, `confirmTitle`, `confirmText`, `confirm`, `lockedReasons.trash`). Checked on development with a throwaway document: confirm, cancel, delete, the copy kept (hidden value included), counts refreshed; the test document and its copy were removed afterwards.
- [x] 2026-12-05: Data Atlas 1.4, History and restore ([spec](screens/STUDIO_DATABASE_BUSINESS.md) §5a): every edit, delete and restore made in Data Atlas is recorded in full in the new `atlas_history` collection (not listed, not editable; indexes `history_recent` and `history_by_document`). A History item at the top of the rail opens the History view (`?tab=history`, filter by action, 20 per page); the drawer's History button narrows it to one document. The entry drawer shows an edit's changed fields before and after, or a deleted document with Restore (`POST /api/studio/database/restore`), which puts it back with the same `_id`, types and hidden values; refused when the `_id` is taken again, already restored, or the collection is read-only. Replaces the 1.3 `deleted_documents` copy (that collection is gone; it was empty on development). Development `studio-shell` version 43 (`database.history`, new `edit.confirmText`, `lockedReasons.trash` removed). Checked on development with a throwaway document: edit (before/after table), delete, the "exists" refusal, restore (hidden value and date types intact), the "already" and "missing" refusals, the action and document filters; the test document and its history entries were removed afterwards.
- [x] 2026-12-05: Data Atlas 1.5, bulk delete ([spec](screens/STUDIO_DATABASE_BUSINESS.md) §5): in table view each row of an editable collection has a checkbox (header box ticks the page); a bar shows "{n} selected", Clear and Delete selected, which asks first and posts to `POST /api/studio/database/bulk-delete` (at most 100 ids). Each document is recorded in History as its own delete, so each restores on its own; ids already gone are skipped and reported. Development `studio-shell` version 44 (`database.bulk`). Checked on development with three throwaway documents: selection, the partial header box, the confirm; the server code run directly against development (locked and missing collections refused, two deleted, a junk id and an unknown id skipped, a repeat skipped), both History entries restored one by one; test documents and entries removed afterwards. The dev server's hot reload kept an old `edit.ts`, so the final click-through (toast) wasn't seen in the browser.

## Open items

- [x] 2026-12-05: Production `studio-shell` has the Data Atlas copy: development version 44 copied over (production v16 → v17; v16 kept in `site_screen_versions`). Production differed only in `groups`, `modules.database` and `database`; the result passes the new schema. `atlas_history` and its indexes are created by `ensureIndexes` on the first request after the deploy.

- [x] 2026-12-05: Production admin stored in `admin_users` (`set-admin.mjs --from-env` with `.env.production`). Still to do by the owner, once the access code is saved in a password manager: delete `ADMIN_EMAIL` and `ADMIN_ACCESS_CODE` from `.env.production` (no longer read).
- [x] 2026-12-06: Production database checked against development after the speed work (`ba7d9ff`, no content changes). Every `site_screens` document has the same content on both; `atlas_history` and every index the code creates already exist on production. Nothing to move. Development still has old leftovers that the code doesn't use (`user`, `users`, the `session_user` index); they were not copied.

- [x] 2026-12-06: Production database has the Downloads record (`site_screens/downloads` v1, the resume) and `studio-shell` `editor.screens.downloads` (v17 → v18, v17 kept in `site_screen_versions`). Every production screen validates. The live site, still on the old code, ignores both. Backup of the previous production `site_screens` kept locally outside the repo.
- [ ] Production, right after deploying the downloads code: point the two home resume links to `/api/download/resume` (`about.primary.href` and the Resume row in `contact.details`), in Content Forge or by asking Claude. Before the deploy that address doesn't exist on production, so the links were left on the GitHub address. Development already has them (home v13).

- [ ] Vercel: after the deploy, delete `ADMIN_EMAIL` and `ADMIN_ACCESS_CODE` from Preview and Production (no longer read).

- [ ] Pulse: enable Web Analytics in the Vercel project. Locally `.env.local` has the project, team and token (2026-11-27). Web Analytics is enabled for md-musamil and Pulse reads it locally (0 visits so far). Hobby keeps 31 days, so the 90-day range shows the plan message. Still to do: add the three variables in Vercel (Preview and Production) and redeploy so visits are collected. Production studio-shell also needs `pulse.errors.disabled` and the new `pulse.errors.plan` text; `pulse.ranges.quarter` is no longer used. In Vercel, the owner adds all three for Preview and Production. Until then Pulse shows its setup card; the live data path is untested.

- [x] Production, before deploying this code: the `studio-shell` content needs `inbox` (with `bell`), `launchpad` (with `versions`, `status`, `outline` and `versions.changedLabel`), `missionControl` (with `attention`, `attentionOne`, `allClear`, `traffic`, `checklist`, `activity`), `pulse` and `editor.sections` (the old `editor.allSections` is gone) (plus the updated `modules.release.description` and `editor.screens.home.description`), or the studio pages fail validation. Same copy as the seed.
- [x] Production: the home content needs the `education` section (moved out of `recognition`, whose `education` and `educationLabel` are gone), renumbered header indices (education 03 … contact 07), the Education link in `nav.links` and `footer.links`, and `contact.form.prompts`. It also needs `contact.form` and the new footer fields (`wordmark`, `clock`, `linksLabel`, `socialsLabel`); the `contact_conversations` indexes are created on first use.
- [x] Seed the home screen on production (`npm run seed:screens:prod -- --only=home`, plus its studio-shell `editor.screens` entry) once development is complete.
- [x] Seed the name splash on production (`npm run seed:screens:prod -- --only=splash`) and add its entry to the production studio-shell `editor.screens`; until then production shows no splash.

- [ ] Delete the local `vercel-env/` folder after saving the production access code in a password manager.

- [ ] Set the real upgrade window: `timeline.windowStart` and `timeline.targetAt` currently hold a placeholder of 22 Nov → 31 Dec 2026 UTC.

- [ ] Choose a longer production access code (`npm run admin:set:prod`).
- [ ] Delete the old `.env.local` (its values now live in `.env.development`; it would override both env files).

## On hold (waiting for instructions)

- Public portfolio
- Studio modules still to build: Resume Lab; replying to messages from the studio (email integration)
- UI design and styling for the studio modules (the login is done)

## 2026-11-27: Inbox bell, Launchpad and Mission Control redesigns, previews for every screen

- Content Forge: only Home is split into section entries. Home and the name splash now have a live preview (the frame scrolls to the open section; the splash loops). Preview frames are not counted by Vercel Analytics.
- Studio topbar: a messages bell with the unread count and the newest unread messages.
- Launchpad: a launch console (status strip, page outline with switchable section blocks, version timeline).
- Mission Control: command banner, 7-day traffic, health check, activity timeline, recent messages.
- Dev DB: studio-shell has `inbox.bell`, `launchpad.status`, `launchpad.outline`, `launchpad.versions.changedLabel`, and the new `missionControl` fields.
- [x] Production: the splash content needs `skipKey` ("Esc"), or the splash fails validation. Same as the seed.
- [x] Production: the home content needs `education.kicker` ("Certificate of qualification"), or the home page fails validation. Same as the seed.
- [x] Production: the `studio-shell` content needs `editor.hiddenSection` (`tag`, `title`, `text`, `action`), or Content Forge fails validation. Same as the seed; added on development 2026-12-03.
- [x] Production: the `studio-shell` content needs the Inbox chat copy (`inbox.started`, `inbox.days`, `inbox.composer`, `inbox.details`, `inbox.copyEmail`, `inbox.emailCopied`, `inbox.messageCount`), or the studio fails validation. Same as the seed; added on development 2026-12-03 (version 31).
- [x] Production: insert the chat bot screen (`site_screens/assistant`): `node --env-file=<production env> scripts/seed-screens.mjs --only=assistant`. Without it the bot simply stays off. Added on development 2026-12-03 (version 1).
- [x] Production: the `studio-shell` content needs `inbox.bot` (`tag`, `visitor`, `sender`, `noEmail`) and `editor.screens.assistant`, or the studio fails validation. Same as the seed; added on development 2026-12-03 (version 32).
- [x] Production: the `studio-shell` content needs `inbox.sources` (`label`, `all`, `form`, `assistant`) for the Inbox source filter, or the studio fails validation. Same as the seed; added on development 2026-12-03 (version 33).
- [x] Production: the `assistant` content needs `splash` (`eyebrow`, `title`, `body`, `start`), `you` and `suggestionsLabel` for the chat bot's splash and new chat look, or the bot fails validation. Same as the seed; added on development 2026-12-03 (assistant version 2). If the assistant screen is inserted fresh from the seed, it already has them.
- [x] Production: the `assistant` content needs `intents.resume` (`keywords`, `reply`) and `share` (`download`, `open`, `email`), or the bot fails validation; add the **Resume** suggestion and the Contact keywords `links`, `link`, `social`, `socials`, `share` too. Same as the seed; added on development 2026-12-03 (assistant version 4). The resume card needs a Contact detail with a link labelled like "Resume" (or a `.pdf` link), which production already has if it matches development.
- [x] Production: insert the offline screen (`site_screens/offline`): `node --env-file=<production env> scripts/seed-screens.mjs --only=offline`, and add `editor.screens.offline` to the production `studio-shell` (or Content Forge fails validation). Without the offline record the site simply has no offline page or notice. Added on development 2026-12-03 (offline version 1, studio-shell version 35). Spec: [screens/OFFLINE_BUSINESS.md](screens/OFFLINE_BUSINESS.md).
- [x] Production: the `assistant` content needs `errors.offline`, or the chat bot fails validation (and stays off). Same as the seed; added on development 2026-12-03 (assistant version 7).

## 2026-12-06: Public site performance

Measured first, then fixed what the numbers showed. Lab setup: production build (`next build` + `next start`), cold cache, headless Chrome over CDP, slow 4G (150 ms RTT, 1.6 Mbps) and 4× CPU slowdown, median of 5 runs (mobile) or 3 (desktop). Before and after ran side by side on the same machine.

What was heavy on `/`:

- gsap (45 KB gzip) and lenis loaded before hydration, only to drive smooth scroll, which can start a moment later.
- zod (34 KB gzip) loaded for two constants (`CONTACT_LIMITS`, `ASSISTANT_LIMITS`) and the contact form's per-field checks.
- The chat bot (widget, bot face, share cards) hydrated with the page although nobody can open it during the splash.
- 76 skill icons (89 chips, 278 KB) fetched eagerly with the page, so 101 requests ran before `load`.
- The service worker registered right after hydration and then downloaded the offline page's files during the first load.
- The studio's Inter font was preloaded on every public page: `lenis/dist/lenis.css`, imported by the shared `MotionProvider`, made Turbopack's CSS merging pull the studio font CSS into the public routes.

Changes:

- `MotionProvider` imports lenis and `@/lib/motion/gsap` inside the smooth-scroll effect; `lenis.css` moved to `PublicShell` (the studio never runs Lenis).
- `whenPageIdle()` / `usePageIdle()` (`src/hooks/usePageIdle.ts`): window `load`, then an idle callback (2 s timeout; Safari falls back to a timeout).
- The chat bot mounts through `DeferredAssistant` (`next/dynamic`, no SSR) once the page is idle.
- The contact form loads its zod checks when the chat comes into view; the first answer waits for them, and if they can't load the server still checks. The limits live in `contact-limits.ts` and `assistant-limits.ts` (no zod).
- `TechChip` sets its icon once the page is idle; an empty box of the icon's size holds the chip width until then. Still `loading="eager"` (lazy loading misses the pinned 3D cards).
- The service worker registers once the page is idle.
- Permanent Marker (footer only) is no longer preloaded. The hero portrait uses `preload` (Next 16's name for the deprecated `priority`); it stays the only preloaded image.

Results (`/`):

| Metric                         | Before                            | After                            |
| ------------------------------ | --------------------------------- | -------------------------------- |
| Initial JS (HTML scripts)      | 1080 KiB / 340 KiB gzip, 17 files | 828 KiB / 258 KiB gzip, 16 files |
| Preloaded fonts                | 5 (incl. studio Inter)            | 3                                |
| CSS files                      | 3                                 | 2                                |
| Mobile: LCP                    | 6.64 s                            | 5.73 s                           |
| Mobile: `load` event           | 5.97 s                            | 3.22 s                           |
| Mobile: total blocking time    | 289 ms                            | 226 ms                           |
| Mobile: requests before `load` | 101                               | 25                               |
| Mobile: bytes before `load`    | 843 KB                            | 590 KB                           |
| Desktop: LCP                   | 7.01 s                            | 6.09 s                           |
| Desktop: `load` event          | 6.24 s                            | 3.49 s                           |
| Desktop: total blocking time   | 397 ms                            | 342 ms                           |

The LCP element is the splash's end-card tagline, which fades in at a fixed point of the splash timeline. The timeline starts after hydration and `document.fonts.ready`, so LCP moves with hydration time; the gain above is the splash starting about 0.9 s sooner. What remains in the first load is mostly React/Next and `motion` (about 90 KB gzip, used by almost every section).

Checked: hero, splash (skip and Esc), skill cards with icons, Lenis smooth scroll, contact chat (an invalid email is still refused), chat bot launcher, panel and splash, `/offline`, `/404` and the studio login match the build from before. The service worker registers after idle and serves `/offline` with the server stopped (headless Chrome; the app's browser pane can't register service workers at all). Typecheck, lint and `next build` pass.

## 2026-12-06: Downloads served from the site

- Every download now comes from the site's own address: `GET /api/download/:file` ([spec](features/DOWNLOADS.md)). The resume links (About button, Contact row, chat bot card) point to `/api/download/resume` and save the file in place as `Name_Resume.pdf`; the GitHub address is no longer in the page.
- The file list is a new database record, `site_screens/downloads` (`files[]`: `key`, `fileName`, `source`), edited in Content Forge as "Downloads" and read only on the server.
- Security: the visitor names a key, never an address (no open proxy); sources must be https on `raw.githubusercontent.com` (checked on save and before each fetch); no redirects; the bytes must be a PDF; 10 MB and 8 s caps; 20 downloads per client per 10 minutes (in memory, per instance); cross-site fetches and embeds get 403 while plain link clicks from other sites still work; `attachment`, `nosniff`, `sandbox` CSP (set in `next.config.ts`, which overrides route headers), `CORP same-origin`, `noindex`. The server keeps a 10-minute copy and serves the last good copy if the source is down; browsers revalidate with an ETag (304).
- Dev DB: `downloads` v1, home v13 (the two resume links), `studio-shell` v45 (`editor.screens.downloads`). Seed: `downloads` with no files, plus the editor entry.
- Checked on development: the PDF served with the right headers, 304 with the ETag, unknown and malformed keys 404, POST 405, cross-site fetch 403 and cross-site link click 200, 429 after 20 downloads with `Retry-After`, a missing source and a non-PDF source 502 (temporary entries, removed afterwards), the schema refusing http, other hosts, an IP address, credentials, a port, bad keys and names and duplicate keys. In the browser: both home links and the chat bot card use `/api/download/resume` with `download`, and the GitHub address is in neither the HTML nor the page. Every development screen validates. Typecheck and lint pass. The Content Forge "Downloads" entry wasn't opened (no development sign-in); it uses the same generic editor as the Contact details.
