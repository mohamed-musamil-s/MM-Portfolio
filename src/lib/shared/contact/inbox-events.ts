import type { ConversationSummary } from "./contact-schema";

/** What the studio's topbar bell shows: the unread count and the newest unread conversations. */
export type InboxSnapshot = { unread: number; recent: ConversationSummary[] };

const SHOWN = 5;

/** Unread, not archived, newest first: what the bell counts. */
export const toSnapshot = (items: ConversationSummary[]): InboxSnapshot => {
  const unread = items.filter((item) => item.unread && item.status === "open");
  return { unread: unread.length, recent: unread.slice(0, SHOWN) };
};

/** Fired in the studio whenever a conversation changes (read, unread, archived), so the topbar bell can refresh. */
export const INBOX_CHANGED = "studio:inbox-changed";

export const announceInboxChange = () => window.dispatchEvent(new Event(INBOX_CHANGED));

/** Fired by the bell with every fresh conversation list it reads, so the Inbox page shows the same picture. */
export const INBOX_SNAPSHOT = "studio:inbox-snapshot";

export const shareInboxList = (conversations: ConversationSummary[]) =>
  window.dispatchEvent(new CustomEvent<ConversationSummary[]>(INBOX_SNAPSHOT, { detail: conversations }));

/** Fired by the bell to open a conversation when the Inbox is already the current page. */
export const INBOX_OPEN = "studio:inbox-open";

export const requestInboxOpen = (id: string) =>
  window.dispatchEvent(new CustomEvent<string>(INBOX_OPEN, { detail: id }));
