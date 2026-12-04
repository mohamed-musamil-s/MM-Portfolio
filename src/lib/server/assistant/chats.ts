import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import { getDb } from "../db/mongodb";
import { contactConversationsCollection, type ContactConversationDocument } from "../db/collections";
import type { RateCheck } from "../contact/conversations";

/*
 * Chat bot conversations (docs/components/ASSISTANT_BUSINESS.md §5), stored with
 * the contact-form ones (channel "assistant") so the studio Inbox shows them.
 * The visitor's browser holds a random token; only its hash is stored.
 */

/** New chats allowed per client per hour, and overall per hour. */
export const ASSISTANT_RATE = { perClient: 10, overall: 300, windowMs: 60 * 60 * 1000 } as const;
/** Messages kept per chat; answers continue after this, unsaved. */
export const ASSISTANT_MAX_MESSAGES = 40;

type Message = ContactConversationDocument["messages"][number];

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export const checkAssistantRate = async (ipHash: string): Promise<RateCheck> => {
  const collection = contactConversationsCollection(await getDb());
  const since = new Date(Date.now() - ASSISTANT_RATE.windowMs);
  const [fromClient, overall] = await Promise.all([
    collection.countDocuments({ "meta.ipHash": ipHash, createdAt: { $gte: since }, channel: "assistant" }),
    collection.countDocuments({ createdAt: { $gte: since }, channel: "assistant" }),
  ]);
  if (fromClient >= ASSISTANT_RATE.perClient || overall >= ASSISTANT_RATE.overall) {
    return { allowed: false, retryAfterSeconds: Math.ceil(ASSISTANT_RATE.windowMs / 1000) };
  }
  return { allowed: true };
};

/** Starts a chat with its first exchange; returns its id and the token that continues it. */
export const createAssistantChat = async (
  topic: string,
  messages: Message[],
  unread: boolean,
  meta: Omit<ContactConversationDocument["meta"], "tokenHash">,
): Promise<{ chatId: string; token: string }> => {
  const token = randomBytes(24).toString("base64url");
  const now = new Date();
  const result = await contactConversationsCollection(await getDb()).insertOne({
    channel: "assistant",
    visitor: { name: "", email: "" },
    topic,
    status: "open",
    unread,
    messages,
    createdAt: now,
    lastMessageAt: now,
    meta: { ...meta, tokenHash: hashToken(token) },
  });
  return { chatId: result.insertedId.toHexString(), token };
};

/**
 * Adds an exchange to a chat the caller holds the token for. "missing" when the id or token doesn't match
 * (start a new chat); "full" once the chat holds ASSISTANT_MAX_MESSAGES (answer without saving).
 */
export const appendAssistantMessages = async (
  chatId: string,
  token: string,
  messages: Message[],
  unread: boolean,
): Promise<"saved" | "full" | "missing"> => {
  const collection = contactConversationsCollection(await getDb());
  const filter = { _id: new ObjectId(chatId), channel: "assistant" as const, "meta.tokenHash": hashToken(token) };
  const result = await collection.updateOne(
    { ...filter, [`messages.${ASSISTANT_MAX_MESSAGES - messages.length}`]: { $exists: false } },
    {
      $push: { messages: { $each: messages } },
      $set: { lastMessageAt: messages.at(-1)?.at ?? new Date(), ...(unread ? { unread: true } : {}) },
    },
  );
  if (result.matchedCount === 1) return "saved";
  return (await collection.countDocuments(filter, { limit: 1 })) === 1 ? "full" : "missing";
};
