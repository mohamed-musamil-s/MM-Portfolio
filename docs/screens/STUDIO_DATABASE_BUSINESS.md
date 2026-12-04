# Screen: Database (`/studio/database`), Business Spec

Version 1.5, 2026-12-05 (1.1: workbench layout, table view with a document drawer, search, filters and sort, loading state in the explorer; 1.2: documents can be edited; 1.3: and deleted; 1.4: History of every change, with restore for deleted documents; 1.5: bulk delete from the table). A window into the MongoDB Atlas database this deployment uses: which database it is, whether the connection is healthy, every collection with its size, and the documents with their values, which can be edited or deleted where no other studio tool owns them, with a history of every change and restore for deleted documents. Studio surface ([ADMIN_STYLE.md](../ADMIN_STYLE.md)), same card language as Pulse and Mission Control.

## 1. Purpose

The admin can check the data behind the site without opening the Atlas console: that a screen record exists, what a conversation holds, how many sessions are open, whether the production database got a change, and fix a value by hand (a conversation's topic, a stray field) without the Atlas console. Collections another studio tool manages stay read-only here, so their checks and history are never bypassed (§5). Nothing can be added.

## 2. Where the data comes from

- The deployment's own connection (`MONGODB_URI`, `MONGODB_DB`): development and Preview show the development database, production shows production. There is no switch between databases and no second set of credentials.
- Read on the server on every request (session required, `requireSession`). Nothing is cached.
- Collections whose names start with `system.` are not listed.

## 3. Layout (workbench)

```
┌ Data Atlas ────────────────────────────────────────────────── [LIVE DATA] ┐
│ ● Connected │ cluster host │ mm-portfolio │ MongoDB 8.0 │ 42 ms │ 9 · 1,204 · 3.1 MB │
│ ┌──────────────────┬──────────────────────────────────────────────────────┐ │
│ │ [filter]         │ site_screens  12 of 40 match          indexes ▾      │ │
│ │ site_screens  40 │ [search values…]  [+ Filter]  [Sort ▾]  [Table|Docs] │ │
│ │ ▬▬▬▬▬▬▬▬▬▬       │ (status is open ×) (version > 3 ×)  Clear all        │ │
│ │ sessions       2 │ ┌ _id ──────┬ version ┬ status ┬ updatedAt ───────┐ │ │
│ │ ▬                │ │ "home"    │ 12      │ "live" │ 2026-12-05 …     │ │ │
│ │ …                │ │ …         │         │        │                  │ │ │
│ │                  │ └───────────┴─────────┴────────┴──────────────────┘ │ │
│ │                  │ ‹ Previous          Page 1 of 2           Next ›     │ │
│ └──────────────────┴──────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────┘
```

- **Status strip:** one slim bar: status dot (green connected, red failed), cluster host only (never the user, password or query string), database name, server version, `ping` round trip, then collection count, total documents and data size.
- **Workbench:** one panel split in two.
  - **Collections rail** (left on `lg`, above on smaller screens): every collection, alphabetical, with its document count and a thin bar showing its share of the largest collection; a filter field narrows the list by name. The selected one is highlighted; the first is selected when none is chosen.
  - **Explorer:** the collection name, "N of M match" when filters are on (otherwise the count), the index names, the toolbar, the active filter chips, the documents and the pager.
- **Table view** (default): one column per top-level field (up to 12, `_id` first, then by how often the field appears), a sticky header, horizontal scroll. Cells show one-line values: strings in quotes, numbers, booleans, dates, ObjectIds, `{n keys}` / `[n items]` for nested values, an empty cell when the field is missing. Clicking a row (or the button in its first cell, by keyboard) opens the **document drawer** on the right: the `_id`, its size, Copy JSON and the full tree.
- **Documents view:** the collapsible document rows of version 1.0: `_id`, up to two summary values and the size; opened, every field as a tree:
  - strings in quotes, numbers, booleans and `null` in their own tones, ObjectIds as `ObjectId("…")`, dates as a readable date with the ISO value on hover;
  - objects and arrays fold and unfold, showing their key or item count when folded;
  - strings over 240 characters are clipped with Show more / Show less;
  - Copy JSON copies the document as JSON (with hidden fields still hidden).
- **Loading:** while a collection, search, filter, sort or page loads, the centre of the explorer (right box) shows a database stack whose three disks lift apart in a wave over a soft halo, with "Loading documents…" under it. The toolbar stays usable, so typing in search never loses focus. Opening another collection shows that collection's name above the loader, and the rail highlights it at once. The loader fades in after 150 ms, so quick answers don't flash it; with reduced motion it stands still.
- Documents are newest first (`_id` descending) unless sorted otherwise, 20 per page, with Previous / Next and "Page N of M".

## 4. Search, filters and sort

- **Search** (the toolbar field): case-insensitive "contains" across every text field seen in the collection (top level and one level down), plus an exact `_id` match. It applies as you type (after a short pause) and on Enter.
- **Filters** ("+ Filter"): pick a field, a condition and a value. Up to 5 filters, all must match. Each shows as a chip ("status is open") with a remove button; "Clear all" removes every filter and the search.
  - Fields come from the newest 200 documents (top level and one level down, such as `meta.source`); each field's type is the type seen there.
  - Conditions depend on the type:

    | Type          | Conditions                                                   | Value               |
    | ------------- | ------------------------------------------------------------ | ------------------- |
    | text          | is, is not, contains, exists, is missing                     | text                |
    | number        | is, is not, greater than, less than, exists, is missing      | number              |
    | date          | is (that UTC day), is not, after, before, exists, is missing | date picker         |
    | true/false    | is, is not, exists, is missing                               | true / false        |
    | ObjectId      | is, is not, exists, is missing                               | 24-character hex id |
    | object / list | exists, is missing                                           | none                |
    | mixed types   | is, is not, contains, exists, is missing                     | text                |

- **Sort:** Newest first (default), Oldest first, or any number, text or date field low to high / high to low.
- **The address holds the view:** `?c=sessions&view=list&q=chrome&f=status:eq:open&f=version:gt:3&sort=updatedAt:desc&page=2`. A view can be bookmarked, shared with yourself and the back button works. Changing the search, a filter or the sort goes back to page 1; switching collection clears them.
- **Safety:** filters and sorts only use fields seen in the collection; hidden fields (§6) can never be searched, filtered or sorted on, so their values can't be guessed. Values are limited to 200 characters, text is matched literally (no patterns), and each query stops after 5 seconds. A filter the server can't read (wrong type, unknown field) is dropped and its chip doesn't show.

## 5. Editing and deleting

- **Where:** the document drawer has an **Edit** button. It opens the document as JSON in an editor (monospace, the full document, nothing clipped): ObjectIds as `{"$oid": "…"}`, dates as `{"$date": "…"}`, large numbers as `{"$numberLong": "…"}`, so types survive the round trip. **Save** writes it back; **Cancel** leaves it unchanged. The editor text is fetched when Edit is pressed, so it is the stored document, not the table's copy.
- **Read-only collections** (a lock in the rail and a note in the drawer, no Edit or Delete button; the server refuses too):

  | Collection                                 | Why                                                               |
  | ------------------------------------------ | ----------------------------------------------------------------- |
  | `site_screens`                             | Edited in Content Forge, which validates and versions every save. |
  | `site_screen_versions`                     | The screens' history; changing it would rewrite the past.         |
  | `site_settings`                            | Changed in Launchpad (maintenance, section switches).             |
  | `admin_users`, `sessions`, `auth_attempts` | Sign-in and security records.                                     |

  Every other collection, including ones added later, can be edited and deleted from.

- **Rules the server checks on Save:**
  - the text is valid JSON and an object; the `_id` is unchanged;
  - hidden fields (§6) must still read `"[hidden]"` and stay where they were; the stored value is kept. No new field with a hidden-looking name can be added;
  - the document hasn't changed since Edit was pressed (otherwise "changed since you opened it"); it still exists;
  - the request carries an admin session and comes from the studio (same origin).
- **After saving:** a "Document saved" toast, the drawer shows the new values, and the table refreshes. The save is logged on the server (collection, `_id`, who). There is no undo: Copy JSON before editing keeps the old version.
- **Delete:** the drawer's **Delete** button (next to Edit) asks first, inside the drawer: "Delete this document?" with what happens, **Cancel** and **Delete document** (red). Confirmed:
  - the server records the whole document in History (§5a), then removes it; a document that no longer exists is reported, not an error;
  - a "Document deleted" toast, the drawer closes, the table and the rail's counts refresh.
  - Same session, same-origin and read-only rules as Save.
- **Bulk delete** (table view, editable collections only):
  - each row starts with a checkbox, and the header checkbox selects or clears every row on the page; ticking a box doesn't open the drawer;
  - with one or more ticked, a bar above the table shows "{n} selected", **Clear** and **Delete selected** (red);
  - **Delete selected** asks first, in the bar: "Delete {n} documents?", "They disappear from {collection}. You can restore each one from History.", **Cancel** and **Delete {n} documents**;
  - confirmed, each document is recorded in History as its own delete (restored one by one, §5a), then removed; documents already gone are skipped and reported ("{n} deleted; {skipped} were already gone");
  - a "{n} documents deleted" toast, the selection clears, the table and counts refresh;
  - the selection belongs to the page shown: changing page, search, filter, sort or view clears it. At most one page (20) per request;
  - same session, same-origin and read-only rules as Save; read-only collections show no checkboxes.
- Works the same on production, where it writes to the production database.

## 5a. History and restore

- **What's recorded:** every change made in Data Atlas, in the `atlas_history` collection: the action (`edit`, `delete`, `restore`), the collection, the document's `_id`, the document **before** and **after** (in full, hidden values included, never shown), when and by whom. Changes made elsewhere (Content Forge, Inbox, the site itself) are not in it. Entries are kept; nothing removes them. `atlas_history` is not listed among the collections and can't be edited or deleted.
- **Where:** a **History** item at the top of the collections rail opens the History view in the right box (`?tab=history`); the document drawer's **History** button opens it filtered to that document (`&hc=<collection>&hid=<_id>`, shown as a chip with "All documents" to clear it).
- **History view:** newest first, 20 per page, filter by action (All, Edited, Deleted, Restored). Each entry: an action badge (Edited blue, Deleted red, Restored green), the collection and `_id`, for edits how many fields changed, when and by whom, and "Restored" on deletes that have been restored. The address holds the view (`&a=delete&page=2`).
- **Entry drawer** (click an entry):
  - **Edited:** each changed field by its path (`visitor.name`, `messages`): before and after, side by side; "not set" where a field was added or removed. Hidden fields never show their values.
  - **Deleted:** the document as it was, and **Restore** (or "Restored on … by …" once done).
  - **Restored:** the document as it was put back.
  - **Open document** goes to the document in its collection (edits and restores).
- **Restore:** puts the deleted document back into its collection exactly as it was (same `_id`, types and hidden values), records a `restore` entry and marks the delete as restored ("Document restored" toast; the rail's count goes up). Refused when a document with that `_id` exists again ("Delete or rename it first"), when it was already restored, or when the collection is read-only now. A delete can be restored once.

## 6. Hidden values

Some fields must never show, even to the admin: any key ending in `hash`, `token`, `secret` or `password`, or named `accessCode` (case ignored). For example `admin_users.codeHash`, `sessions.tokenHash` and `contact_conversations.meta.ipHash`. Their values are replaced on the server, before anything reaches the browser, with a "hidden" badge.

## 7. Content (database)

All text comes from `site_screens/studio-shell`: `modules.database` (sidebar label, page title, description) and `database`:

| Field                                                                                                                                | Default                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `modules.database`                                                                                                                   | `Database` · `Data Atlas` · "Browse and edit the live MongoDB data behind the site."                                                                                                                                                                                                                                               |
| `badge`                                                                                                                              | `Live data`                                                                                                                                                                                                                                                                                                                        |
| `connection.title` / `connected` / `failed`                                                                                          | `Connection` / `Connected` / `Not connected`                                                                                                                                                                                                                                                                                       |
| `connection.cluster` / `database` / `server` / `latency`                                                                             | `Cluster` / `Database` / `Server` / `Ping`                                                                                                                                                                                                                                                                                         |
| `connection.collections` / `documents` / `storage`                                                                                   | `Collections` / `Documents` / `Data size`                                                                                                                                                                                                                                                                                          |
| `collections.title` / `filter` / `empty` / `noMatch`                                                                                 | `Collections` / `Filter collections` / "This database has no collections yet." / `No match`                                                                                                                                                                                                                                        |
| `documents.count` / `indexes` / `empty`                                                                                              | `{n} documents` (`countOne` `{n} document`) / `Indexes` / "This collection is empty."                                                                                                                                                                                                                                              |
| `documents.page` / `previous` / `next`                                                                                               | `Page {page} of {pages}` / `Previous` / `Next`                                                                                                                                                                                                                                                                                     |
| `documents.expand` / `collapse` / `copy` / `copied` / `hidden` / `showMore` / `showLess` / `items` / `itemsOne` / `keys` / `keysOne` | `Show document` / `Hide document` / `Copy JSON` / `Copied` / `hidden` / `Show more` / `Show less` / `{n} items` (`itemsOne` `{n} item`) / `{n} keys` (`keysOne` `{n} key`)                                                                                                                                                         |
| `explore.search` / `filter` / `addFilter` / `add` / `cancel` / `clear` / `remove`                                                    | `Search values` / `Filter` / `Add a filter` / `Add` / `Cancel` / `Clear all` / `Remove filter`                                                                                                                                                                                                                                     |
| `explore.field` / `operator` / `value` / `limit`                                                                                     | `Field` / `Condition` / `Value` / `Up to 5 filters`                                                                                                                                                                                                                                                                                |
| `explore.operators.eq` / `ne` / `contains` / `gt` / `lt` / `after` / `before` / `exists` / `missing`                                 | `is` / `is not` / `contains` / `greater than` / `less than` / `after` / `before` / `exists` / `is missing`                                                                                                                                                                                                                         |
| `explore.sort` / `newest` / `oldest` / `ascending` / `descending`                                                                    | `Sort` / `Newest first` / `Oldest first` / `{field}, low to high` / `{field}, high to low`                                                                                                                                                                                                                                         |
| `explore.view` / `table` / `list`                                                                                                    | `View` / `Table` / `Documents`                                                                                                                                                                                                                                                                                                     |
| `explore.matching` / `noResults` / `open` / `size` / `loading`                                                                       | `{n} of {total} match` / "No documents match this search." / `Open document` / `{size} · {n} fields` / `Loading documents…`                                                                                                                                                                                                        |
| `edit.edit` / `save` / `saving` / `cancel` / `saved` / `loading`                                                                     | `Edit` / `Save` / `Saving…` / `Cancel` / `Document saved` / `Opening…`                                                                                                                                                                                                                                                             |
| `edit.hint`                                                                                                                          | "Edit as JSON. ObjectIds and dates keep their {\"$oid\"} and {\"$date\"} form; hidden fields stay \"[hidden]\"."                                                                                                                                                                                                                   |
| `edit.locked` / `lockedReasons.contentForge` / `history` / `launchpad` / `security`                                                  | `Read only` / "Screens are edited in Content Forge, which checks and versions them." / "Saved versions are the screens' history and can't be changed." / "Site settings are changed in Launchpad." / "Sign-in and security records can't be edited."                                                                               |
| `edit.delete` / `deleting` / `deleted` / `confirmTitle` / `confirmText` / `confirm`                                                  | `Delete` / `Deleting…` / `Document deleted` / `Delete this document?` / "It disappears from {collection}. You can restore it from History." / `Delete document`                                                                                                                                                                    |
| `bulk.select` / `selectAll` / `selected` / `clear` / `delete`                                                                        | `Select` / `Select all on this page` / `{n} selected` / `Clear` / `Delete selected`                                                                                                                                                                                                                                                |
| `bulk.confirmTitle` / `confirmTitleOne` / `confirmText` / `confirm` / `confirmOne` / `deleting`                                      | `Delete {n} documents?` / `Delete 1 document?` / "They disappear from {collection}. You can restore each one from History." / `Delete {n} documents` / `Delete document` / `Deleting…`                                                                                                                                             |
| `bulk.deleted` / `deletedOne` / `partial`                                                                                            | `{n} documents deleted` / `1 document deleted` / `{n} deleted; {skipped} were already gone`                                                                                                                                                                                                                                        |
| `edit.errors.json` / `object` / `id` / `hidden` / `conflict` / `missing` / `locked` / `failed`                                       | "This isn't valid JSON: {error}" / "The document must be a JSON object." / "The _id can't be changed." / "Hidden fields must stay \"[hidden]\"." / "This document changed since you opened it. Cancel and edit again." / "This document no longer exists." / "This collection can't be edited here." / "Couldn't save. Try again." |
| `history.title` / `description` / `open` / `empty` / `noMatch`                                                                       | `History` / "Every edit, delete and restore made in Data Atlas, newest first." / `History` / "No changes yet." / "No changes match."                                                                                                                                                                                               |
| `history.all` / `actions.edit` / `actions.delete` / `actions.restore`                                                                | `All` / `Edited` / `Deleted` / `Restored`                                                                                                                                                                                                                                                                                          |
| `history.count` / `countOne` / `fields` / `fieldsOne` / `by` / `notSet`                                                              | `{n} changes` / `{n} change` / `{n} fields changed` / `{n} field changed` / `by {who}` / `not set`                                                                                                                                                                                                                                 |
| `history.field` / `before` / `after` / `document` / `allDocuments` / `openDocument`                                                  | `Field` / `Before` / `After` / `Document` / `All documents` / `Open document`                                                                                                                                                                                                                                                      |
| `history.restore` / `restoring` / `restored` / `restoredOn`                                                                          | `Restore` / `Restoring…` / `Document restored` / `Restored {when} by {who}`                                                                                                                                                                                                                                                        |
| `history.errors.exists` / `already` / `missing` / `locked` / `failed`                                                                | "A document with this _id is in {collection} again. Delete or rename it first." / "This document was already restored." / "This history entry no longer exists." / "This collection can't be changed here." / "Couldn't restore. Try again."                                                                                       |
| `errors.connection`                                                                                                                  | "Couldn't reach the database. Check MONGODB_URI and the Atlas network access list."                                                                                                                                                                                                                                                |
| `errors.query`                                                                                                                       | "This search couldn't run or took too long. Try a narrower filter."                                                                                                                                                                                                                                                                |

## 8. Accessibility

- The collections list is a `nav` of links with `aria-current` on the selected one.
- Document rows are buttons with `aria-expanded`; the tree is plain nested lists, readable by screen readers.
- Each table row's first cell is a button ("Open document N"), so rows open by keyboard too; the drawer is a dialog with a title, closes on Escape and returns focus.
- Every toolbar control has a label; the filter chips' remove buttons say which filter they remove.
- Copy announces `Copied` politely. Everything works by keyboard.

## 9. Acceptance criteria

1. `/studio/database` without a session redirects to the login.
2. The connection card shows the cluster host and database name, never the URI's user or password.
3. Every non-system collection is listed with its count; choosing one shows its newest 20 documents.
4. `admin_users.codeHash`, `sessions.tokenHash` and `meta.ipHash` show "hidden"; the real value is not in the page HTML.
5. Paging works and survives a reload (`?c=` and `?page=` in the address).
6. With the database unreachable, the page shows the connection error instead of failing.
7. Only the drawer's Save and Delete and the table's bulk delete change data; nothing can be added.
8. Search finds a document by a word in any of its text fields; a filter such as `status is open` or `version greater than 3` narrows the list and shows as a chip; removing the chip widens it again.
9. Filters, search, sort and view survive a reload and the back button; changing any of them returns to page 1.
10. `codeHash`, `tokenHash` or `ipHash` never appear in the field list, the sort list or the search, and `?f=codeHash:contains:a` is ignored.
11. A row click opens the drawer with the whole document and Copy JSON.
12. In `contact_conversations`, Edit → change `topic` → Save shows "Document saved", and the table and drawer show the new topic; `_id`, dates and ObjectIds keep their types.
13. `site_screens`, `site_screen_versions`, `site_settings`, `admin_users`, `sessions` and `auth_attempts` show a lock and no Edit button, and a direct request to save one is refused.
14. Changing the `_id`, a hidden field's `"[hidden]"`, or saving after someone else changed the document is refused with its message, and nothing is written.
15. Delete asks first; confirmed, the document leaves the table and the rail's count drops by one. Read-only collections have no Delete and a direct request is refused.
16. History lists the edit and the delete newest first, with who and when; the edit shows its changed fields before and after; filtering by action and by document works and survives a reload.
17. Restore on the delete puts the document back with the same `_id`, values and types (hidden values too), shows "Restored …" on the delete and adds a Restored entry; a second restore, or one while a document with that `_id` exists, is refused.
18. In the table, ticking two rows and Delete selected → confirm removes both, shows "2 documents deleted", and History has two Deleted entries that restore separately; read-only collections show no checkboxes and a direct bulk request is refused.
