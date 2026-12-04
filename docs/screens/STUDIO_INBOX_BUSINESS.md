# Screen: Studio Inbox (`/studio/chat`), Business Spec

The studio's chat module ("Inbox" in the navigation). It shows every message sent through the portfolio's contact form ([feature](../features/CONTACT_MESSAGES.md)).

## 1. Business purpose

- One place to read every contact-form conversation, newest first.
- Track what has been read, and archive what is done.
- Answer by email for now. Replies from inside the studio come later: the data model already keeps owner messages in the thread.

## 2. Access

Admin session required (server guard, `requireSession`). The data comes from `GET /api/studio/messages` and `GET`/`PATCH /api/studio/messages/:id` (session, same-origin).

## 3. Layout: a chat workspace

Version 2, 2026-12-03. The Inbox reads like a messenger, so the planned studio replies and chat bot fit in without another redesign.

- **Page header:** module title and description (studio-shell `modules.chat`), plus the unread count.
- **Workspace (one card, fills the viewport under the header on lg and up):**
  - **xl and up:** three columns: conversations (20rem), the chat, and a details rail (18rem).
  - **lg:** conversations and the chat; the details open as a side sheet from the chat header's info button.
  - **Phones:** the list, then the chat full width with a back button; details in a sheet.
- **Conversations column:** search (name, email, topic, message) and filter pills All / Unread / Archived with counts.
  - **Source filter** under the pills: a three-way switch **All sources / Contact form / Chat bot** (`inbox.sources`), each with an icon. It combines with the pills and the search, and the pill counts follow it (so `Unread 2` under Chat bot means two unread bot chats). Default: All sources; it isn't remembered between visits.
  - Each row: initials avatar (unread dot on it), name, relative time, topic, one-line preview, and the message count when there is more than one message. Unread rows are bold. The open row is tinted with an accent edge.
- **Chat header:** back (phones), avatar, name, and `topic · email`. Icon buttons with tooltips: mark read / unread, archive / restore, details.
- **Thread:**
  - Starts with a system line: `Started through the contact form` (`inbox.started`).
  - **Day separators** (`Today`, `Yesterday`, then the date).
  - Messages from the same sender within 5 minutes form a **group**: tight bubbles, one avatar and one time for the group. Visitor messages sit left with the visitor's initials; studio messages sit right in the accent colour, marked `You`.
  - Senders come from one table in the code (`SENDERS`, keyed by the message's `from`), so a bot sender later is one new entry: its side, bubble style, avatar and label.
  - Opens scrolled to the newest message.
- **Composer (docked at the bottom):** a message field and a send button, shown disabled with `Studio replies are coming soon` until studio replies ship, plus **Reply by email** (`mailto:` the visitor with "Re: {topic}"). The note below explains it.
- **Details rail / sheet:** large avatar, name, email with a copy button (`Email copied.`), then Topic, Received, Last message, Messages and Sent from (the page). The same mark-read and archive actions as full buttons.
- Opening an unread conversation marks it read.
- **Chat bot conversations** ([chat bot](../components/ASSISTANT_BUSINESS.md), `channel: "assistant"`): the row and the chat header carry a `Bot` tag; the visitor shows as `Website visitor`; the bot's answers sit on the right with a bot icon, labelled `Bot`. There is no email, so Reply by email and the copy button are hidden and the composer note says so (`inbox.bot.noEmail`). They arrive unread only when the bot couldn't answer a question.
- **Nothing open:** the chat column shows a chat-bubble tile and `Choose a conversation to read it.`

## 4. Content (`site_screens/studio-shell`, `inbox`)

The search placeholder, filter labels, empty states, action labels, the reply note and the toasts. Chat additions: `started`, `days.{today, yesterday}`, `composer.{placeholder, send, soon}`, `details.{title, open, close, lastMessage, messages}`, `copyEmail`, `emailCopied`, `messageCount`; chat bot conversations: `bot.{tag, visitor, sender, noEmail}`; the source filter: `sources.{label, all, form, assistant}`.

## 5. Motion and accessibility

- Studio motion rules apply (ADMIN_STYLE §6b): the workspace fades and slides in once; a newly opened chat fades in; message groups rise in once. Nothing loops.
- The conversation rows are buttons with `aria-current` on the open one. The thread is an `ol` with `aria-label` (the visitor's name); day separators are list items with their date. Every action is a labelled button, and icon-only buttons have tooltips.
- The disabled composer is `disabled` (not focusable) and its note says why.

## 6. Failure behaviour

- If loading or updating a conversation fails, a toast appears and the state rolls back.
- An empty inbox and an empty filter each have their own message.

## 7. Topbar bell

A bell in the studio topbar, on every studio page, left of the account menu.

- **Icon:** with unread messages, a ringing bell (`BellRing`) in full text colour; with none, the plain bell in the muted colour. The swap is animated (see Motion).
- **Badge:** the number of unread conversations that are not archived (`9+` above nine). No badge when there are none. A small pill in the studio accent (`primary`, not the error red) sitting on the button's top-right corner, clear of the bell glyph, with a thin card-coloured ring so it reads as cut out of the button. The button's accessible name says the count ("Messages, 2 unread").
- **Menu:** a header with "Messages" and "{n} new", then the five newest unread conversations (initials, name, time, topic, a two-line preview). A chat bot conversation shows the bot icon instead of initials, `Website visitor` as the name (`inbox.bot.visitor`) and the `Bot` tag. Clicking one opens it in the Inbox (`/studio/chat?open=<id>`), which marks it read; when the Inbox is already the current page, it opens there straight away, every time (even the same conversation again). Below: "Open Inbox". With nothing unread: a bell with a check mark (`BellCheck`, in the success colour) and "You're all caught up."
- **Freshness:** the first count comes from the server with the page. After that the bell re-reads `GET /api/studio/messages` after each page change, when the menu opens, when the window regains focus, when the Inbox marks, archives or restores a conversation, and every 20 seconds while the tab is visible.
- **One picture:** every fresh read is shared with the Inbox page, so the conversation list, the pill counts and the header badge always agree with the bell. If the open chat got new messages (a visitor still talking to the chat bot), the chat reloads and stays read.
- **Motion:** when the icon changes (first unread message, or the last one read), the old icon tips away and shrinks while the new one springs in, in the same spot. The badge springs in when messages arrive and shrinks away when the last is read; when the count changes, the new number rolls up. When the count goes up, the bell also swings once. Nothing animates on page load and nothing loops; with reduced motion only fades remain (no swing, scale, turn or roll).
- **Copy:** `inbox.bell` (`label`, `title`, `count`, `empty`, `viewAll`); bot rows reuse `inbox.bot.{visitor, tag}`.
