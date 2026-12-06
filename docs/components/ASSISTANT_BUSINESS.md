# Component: Portfolio chat bot (Assistant), Business Spec

Version 1.0, 2026-12-03. A floating chat on the public portfolio home that answers visitors' questions about the owner from the portfolio's own content. Free and rule-based: no AI service, no API key, no per-message cost. Its chats land in the studio Inbox as bot conversations ([Inbox](../screens/STUDIO_INBOX_BUSINESS.md)).

## 1. Business purpose

- Give visitors a quick way to ask "what does this person do / know / where have they worked / how do I reach them" without scrolling the whole page.
- Answers always come from the live portfolio content (`site_screens/home`), so they never drift from the page. Hidden sections (Launchpad) are never talked about.
- Hand over the resume (CV) and the contact links in one tap: download or open them from the chat.
- Show the owner what visitors ask. Questions the bot couldn't answer are flagged in the Inbox, which tells the owner what content is missing.

## 2. Where it shows

- The public home page only (`/`), not on maintenance, 404, the splash or Content Forge's preview.
- Off when `assistant.enabled` is false (a switch in Content Forge, screen **Chat bot**).

## 3. Layout and behaviour (public style, [STYLE.md](../STYLE.md))

Version 2, 2026-12-03: an editorial, print-style chat of its own (square shapes, hairline rules, mono microtext), not the rounded messenger look of the Contact chat.

- **Launcher:** a square paper tile with a 1px ink rule and a solid ink plate offset behind it (the same print depth as the panel), fixed at the bottom right (above the page, below the navbar menu and cursor). The widget mounts once the page has loaded and gone idle (`DeferredAssistant`), so its code never delays the first paint; on `/` the name splash covers its corner until then. It shows the bot: a small robot head in ink whose antenna tip is the orange live dot (it pulses). It reads on both the paper and the ink sections. Hover lifts the tile off its plate a little; press pushes it down onto the plate.
  - **A living bot:** the robot behaves on its own. About a second after the page loads it says hello (a hop and a smile). Then every 2 to 4.5 seconds it does one small thing at random: blinks (sometimes twice), glances left or right, looks up at its antenna, wiggles the antenna, tilts its head, hops, or smiles for a moment. With a mouse, its eyes follow the pointer around the page. Hover or keyboard focus on the launcher makes it happy: a smile, a hop and an antenna wiggle, and the smile stays while the pointer is on it. It rests while the tab is hidden. When the panel is open the robot turns into a close icon. Its accessible name is `launcher.open` / `launcher.close`. A short label (`launcher.label`, square, hairline frame) shows beside it on wide screens until the chat is opened on that page view. Reduced motion: the robot stays still (no pulse, actions, eye follow or lift).
- **Panel:** opens above the launcher (phones: almost full screen, with a margin). Square paper card with a 1px ink rule and a solid ink plate offset behind it (print-style depth from overlap, no shadow).
  - **Header:** a minimise button (chevron, `close`) on the left; on the right the `status` line in mono microtext above the `title`, then the square monogram tile with the live dot.
- **Splash (first open, and after Start over):** the welcome screen of the bot.
  - An illustration: a paper speech bubble with a smiling face (ink, offset ink plate behind it) overlapping a smaller ink bubble with three typing dots, with small sparkle marks and a halftone dot field. The only orange is the tongue (one accent per illustration).
  - Then `splash.eyebrow` (mono), `splash.title`, `splash.body`, and the start button `splash.start` (the screen's one solid ink pill). The `disclaimer` sits under it.
  - Motion: the bubbles drop in (one small settle), the sparkles pop in one after another, then the face blinks now and then and the typing dots wave. Reduced motion: everything shows at rest, nothing moves.
- **Chat (after Start):**
  - **Thread:** the greeting first. Bot messages on the left in a square paper bubble with a hairline rule; visitor messages on the right in a square newsprint bubble. Message text and the field use the plain body font (`font-grotesk`), not the logo-M display stack, so names like MongoDB read normally. Under each message a mono line names the sender (`title` for the bot, `you` for the visitor). New messages are revealed with a short wipe from their side. Before each answer a short typing beat (`typing`). An answer about a section has a `jump` link that closes the panel and scrolls the page to that section.
  - **Link cards:** an answer can carry cards under its bubble, one per link (see §4b). Each card: an icon (20px) that matches the link in front of the name (mail for the email, the LinkedIn or GitHub mark when the link goes there, a document for the resume, a chain for any other link), the name in bold, and the value in mono below (a trailing arrow in the content value is dropped). On the right one square ink icon button, whose icon says what it does: a download arrow for the resume, an open-link arrow for links, a send arrow for the email (labelled `share.download` / `share.open` / `share.email` for screen readers and as a tooltip). Links open in a new tab; a site download (`/api/download/…`, the resume) saves in place.
  - **Suggestions:** under the greeting (and after an answer the bot couldn't give) a numbered list headed `suggestionsLabel` (mono): one row per suggestion the bot can answer right now (the page leaves out any whose answer would be the fallback, such as Projects while Selected work is hidden in Launchpad; it comes back when the section is shown), numbered `01`, `02`… in mono, the label, and an arrow, separated by hairlines. Hover or focus wipes the row to ink (the text inverts); the arrow nudges right.
  - **Composer:** a square newsprint field (`placeholder`, at most 300 characters) and a square ink send button (`send`). Enter sends. Under it the `disclaimer` and the `restart` link (back to the splash with a new chat).
- The thread stays while the page is open, and comes back (chat view, not the splash) on the first open after a refresh in the same tab (`sessionStorage`).
- Escape closes the panel; focus moves into the panel on open (the start button on the splash, the field in the chat) and back to the launcher on close.
- Reduced motion: the panel fades instead of rising; no wipes, drop-ins or loops (the dots are static).

## 4. How answers are found

The engine (`src/lib/shared/assistant/engine.ts`) normalises the question (lower case, punctuation removed) and tries, in order:

1. **A named project** (a title in Selected work) → `templates.project` + its summary.
2. **A named company** (Experience) → `templates.company` + the role's highlights (bold marks removed).
3. **A named skill** (Skills groups, Experience stacks; "Node" matches "Node.js") → `templates.skill`, plus `templates.skillUsed` with the companies whose stack has it.
4. **A topic by keywords** (`intents.<key>.keywords`, whole words or phrases; the topic with most matches wins): `about`, `experience`, `skills`, `work`, `education`, `recognition`, `resume`, `contact`, then `thanks` and `greeting`. Each answer starts with `intents.<key>.reply` and adds a short list from the content (roles, skill groups, projects, qualifications, awards, contact details). Long lists are cut with `templates.more`.
5. **Nothing matched** → `fallback`, with the suggestion chips again. This marks the Inbox conversation unread.

### 4b. Resume and links

- **Resume** (`intents.resume`, keywords such as resume, CV, curriculum vitae, download, PDF; checked before Contact so "resume" wins a tie): the reply plus a card for each resume file. A resume file is a Contact detail with a link that is a site download (`/api/download/…`, [DOWNLOADS.md](../features/DOWNLOADS.md)), whose label matches one of the resume keywords, or whose link ends in `.pdf`. With no such detail the topic doesn't match (fallback).
- **Contact:** the reply, a list of the details without a link (location, availability), and cards for the email address and every detail with a link (LinkedIn, GitHub, the resume…).
- The cards come from the home content (`contact.email`, `contact.details[].href`), so they follow Content Forge edits; nothing personal is in the code.
- The Inbox stores the answer text only.

A topic whose section is hidden in Launchpad, or that has nothing to list, is treated as not matched. Placeholders: `{owner}` (navbar name), `{skill}`, `{group}`, `{roles}`, `{company}`, `{title}`, `{period}`, `{location}`, `{category}`, `{n}`.

## 5. API

`POST /api/assistant` (public, same-origin JSON) ← `{ question, chatId?, token? }` → 200 `{ chatId, token, answer: { body, section, suggestions, links } }`; `links[]` is `{ kind: "file" | "link" | "email", label, value, href }`.

- The first question creates a chat; the response's `chatId` and `token` (random, only its SHA-256 is stored) continue it.
- Stored in `contact_conversations` with `channel: "assistant"`, an empty visitor name and email, `topic` = `inboxTopic`, and messages `{ from: "visitor" | "bot" }`. `meta` as for the contact form (hashed IP, user agent, page, referrer).
- **Unread** only when the bot couldn't answer something (so the owner sees questions worth a look); otherwise the chat is stored read.
- **Limits:** 300 characters per question; 40 messages per chat (after that answers still come, but nothing more is stored); 10 new chats per client per hour and 300 overall per hour (429 → `errors.rate`). Bot chats don't count against the contact form's limit.
- Errors: 400 for an empty or too-long question (`errors.tooLong`), 429 as above, no answer at all (the visitor is offline) `errors.offline`, anything else `errors.failed`. The panel shows these as a bot line. See [OFFLINE_BUSINESS.md](../screens/OFFLINE_BUSINESS.md).

## 6. Content (`site_screens/assistant`, schema `assistant-schema.ts`)

`enabled`, `launcher`, `title`, `status`, `splash {eyebrow, title, body, start}`, `greeting`, `you`, `suggestionsLabel`, `placeholder`, `send`, `typing`, `jump`, `restart`, `close`, `disclaimer`, `suggestions[] {label, question}`, `intents.<key> {keywords[], reply}`, `templates`, `share {download, open, email}`, `fallback`, `errors`, `inboxTopic`. The suggestions include **Resume**. Edited in Content Forge (no live preview: the bot isn't on a page of its own).

## 7. Acceptance criteria

1. On `/`, the launcher shows; the first open shows the splash; Start shows the chat with the greeting and the numbered suggestions.
2. "What skills do you have?" lists the skill groups; "Do you know React?" names its group and the companies using it; a company or project name gets its own answer.
3. An answer about a visible section has a jump link that scrolls the page there.
4. A hidden section's topic gets the fallback.
5. The chat shows in the studio Inbox with a Bot tag; a fallback marks it unread.
6. No horizontal scroll at 375 px; Escape closes; the panel scrolls on its own (not the page).
