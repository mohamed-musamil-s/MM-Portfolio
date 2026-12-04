import { NextResponse } from "next/server";
import { appendAssistantMessages, checkAssistantRate, createAssistantChat } from "@/lib/server/assistant/chats";
import { hashClientIp } from "@/lib/server/contact/conversations";
import { getScreenContent } from "@/lib/server/content/screens";
import { getClientIp } from "@/lib/server/http/request";
import { HTTP_STATUS, fail, ok } from "@/lib/server/http/responses";
import { withApi } from "@/lib/server/http/with-api";
import { getSectionVisibility } from "@/lib/server/settings/section-visibility";
import { assistantRequestSchema, type AssistantReply } from "@/lib/shared/assistant/assistant-api";
import { answerQuestion } from "@/lib/shared/assistant/engine";

/**
 * POST /api/assistant <- { question, chatId?, token? }
 * The portfolio chat bot (docs/components/ASSISTANT_BUSINESS.md §5). Public,
 * same-origin JSON only (withApi + proxy). Answers from the live home content
 * and stores the exchange for the studio Inbox: 200 { chatId, token, answer }.
 *
 * Limits: a question of at most 300 characters (400), ASSISTANT_RATE new chats
 * per client and overall per hour (429), ASSISTANT_MAX_MESSAGES kept per chat.
 */

const TRUNCATE = 300;

export const POST = withApi(async (request, { log }) => {
  const parsed = assistantRequestSchema.safeParse(await request.json().catch(() => null));
  const [assistant, home, { visible }] = await Promise.all([
    getScreenContent("assistant"),
    getScreenContent("home"),
    getSectionVisibility(),
  ]);
  if (!assistant.enabled) {
    return fail(HTTP_STATUS.notFound, "not_found", "The chat is switched off.");
  }
  if (!parsed.success) {
    return fail(HTTP_STATUS.badRequest, "invalid_input", assistant.errors.tooLong);
  }
  const { question, chatId, token } = parsed.data;

  const answer = answerQuestion(question, { home, visible, assistant });
  const askedAt = new Date();
  const messages = [
    { from: "visitor" as const, body: question, at: askedAt },
    { from: "bot" as const, body: answer.body, at: new Date(askedAt.getTime() + 1) },
  ];
  // Only questions the bot couldn't answer need the owner's eye.
  const unread = !answer.answered;
  const reply = (ids: { chatId: string; token: string }): NextResponse =>
    ok<AssistantReply>({
      ...ids,
      answer: { body: answer.body, section: answer.section, suggestions: answer.suggestions, links: answer.links },
    });

  if (chatId && token) {
    const saved = await appendAssistantMessages(chatId, token, messages, unread);
    if (saved !== "missing") {
      return reply({ chatId, token });
    }
  }

  const ipHash = hashClientIp(getClientIp(request));
  const rate = await checkAssistantRate(ipHash);
  if (!rate.allowed) {
    log.warn("assistant: rate limited");
    return fail(HTTP_STATUS.tooManyRequests, "rate_limited", assistant.errors.rate, {
      headers: { "Retry-After": String(rate.retryAfterSeconds) },
    });
  }
  const created = await createAssistantChat(assistant.inboxTopic, messages, unread, {
    ipHash,
    userAgent: (request.headers.get("user-agent") ?? "").slice(0, TRUNCATE),
    page: (request.headers.get("referer") ?? "").slice(0, TRUNCATE),
    referrer: (request.headers.get("x-page-referrer") ?? "").slice(0, TRUNCATE),
  });
  log.info({ conversation: created.chatId, answered: answer.answered }, "assistant: chat started");
  return reply(created);
});
