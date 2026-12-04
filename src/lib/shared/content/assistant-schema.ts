import { z } from "zod";

/**
 * Content for the portfolio chat bot (docs/components/ASSISTANT_BUSINESS.md):
 * its UI text, quick replies, the keywords that pick a topic and the answer
 * templates. Answers themselves are built from the home content.
 */

const text = (max: number) => z.string().trim().min(1).max(max);
const maybe = (max: number) => z.string().trim().max(max);

/** Topics the bot can answer, in the order ties are broken. */
export const ASSISTANT_INTENTS = [
  "about",
  "experience",
  "skills",
  "work",
  "education",
  "recognition",
  "resume",
  "contact",
  "thanks",
  "greeting",
] as const;

export type AssistantIntent = (typeof ASSISTANT_INTENTS)[number];

const intent = z.object({
  /** Words or short phrases; any of them in a question points to this topic. */
  keywords: z.array(text(32)).min(1).max(30),
  /** The answer's first line; a list from the content follows for section topics. */
  reply: text(240),
});

export const assistantContentSchema = z.object({
  /** Shows the chat on the portfolio home. */
  enabled: z.boolean(),
  launcher: z.object({ label: text(32), open: text(40), close: text(40) }),
  title: text(40),
  status: text(48),
  /** The welcome screen before the chat starts. */
  splash: z.object({ eyebrow: text(40), title: text(60), body: text(200), start: text(24) }),
  greeting: text(240),
  /** The sender line under the visitor's own messages. */
  you: text(16),
  /** The heading over the numbered suggestions. */
  suggestionsLabel: text(32),
  placeholder: text(60),
  send: text(24),
  typing: text(40),
  /** The link under an answer that scrolls the page to its section. */
  jump: text(32),
  restart: text(32),
  close: text(32),
  disclaimer: maybe(120),
  suggestions: z.array(z.object({ label: text(32), question: text(120) })).max(6),
  intents: z.object({
    about: intent,
    experience: intent,
    skills: intent,
    work: intent,
    education: intent,
    recognition: intent,
    resume: intent,
    contact: intent,
    thanks: intent,
    greeting: intent,
  } satisfies Record<AssistantIntent, typeof intent>),
  /** Placeholders: {owner} {skill} {group} {roles} {company} {title} {period} {location} {category} {n}. */
  templates: z.object({
    project: text(160),
    company: text(160),
    skill: text(160),
    skillUsed: text(160),
    more: text(40),
  }),
  /** The action labels on the link cards under an answer (resume, contact links). */
  share: z.object({ download: text(20), open: text(20), email: text(20) }),
  fallback: text(240),
  errors: z.object({ failed: text(140), rate: text(140), tooLong: text(80), offline: text(140) }),
  /** The topic the chat is filed under in the studio Inbox. */
  inboxTopic: text(40),
});

export type AssistantContent = z.infer<typeof assistantContentSchema>;
