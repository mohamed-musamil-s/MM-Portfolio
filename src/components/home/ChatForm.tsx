"use client";

import { AnimatePresence, motion, useInView } from "motion/react";
import { useMotionTheme } from "@/hooks/useMotionTheme";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { StatusDot } from "@/components/motion/StatusDot";
import { cn } from "@/lib/shared/cn";
import { CONTACT_LIMITS } from "@/lib/shared/contact/contact-limits";
import type { contactSubmissionSchema } from "@/lib/shared/contact/contact-schema";
import type { HomeContent } from "@/lib/shared/content/home-schema";
import { EASE_PRINT } from "@/lib/motion/tokens";
import { SendButton } from "./SendButton";

/*
 * The contact form told as a chat (docs/features/CONTACT_MESSAGES.md). The
 * questions arrive one at a time as bubbles (each after a short "typing"
 * beat); the visitor answers in the composer at the bottom (topics as quick
 * replies). At the end the composer becomes the send button: the impact plays
 * while sending, the check and the full-screen celebration once the server
 * has accepted it, then a thank-you from the other side. Messages go to
 * POST /api/contact and land in the studio's chat module.
 */

type Form = HomeContent["contact"]["form"];
type Step = "name" | "email" | "topic" | "message" | "review" | "sent";
type Bubble = { id: number; from: "host" | "you"; text: string; tone?: "error" };
type Values = { name: string; email: string; topic: string; message: string };
type AnswerShape = typeof contactSubmissionSchema.shape;

/** The "typing" beat before each question. */
const TYPING_MS = 700;
/** Time for the check and the celebration to play before the thank-you arrives. */
const THANKS_DELAY_MS = 1200;

const EMPTY: Values = { name: "", email: "", topic: "", message: "" };

const nextStep = (step: Step, hasTopics: boolean): Step => {
  if (step === "name") return "email";
  if (step === "email") return hasTopics ? "topic" : "message";
  if (step === "topic") return "message";
  return "review";
};

const fill = (text: string, values: Values) => text.replaceAll("{name}", values.name);

/**
 * The answer checks (zod) load on their own, once the chat comes into view, so zod
 * stays out of the page's first load. The first check waits for them if it has to.
 */
let answerShape: Promise<AnswerShape> | null = null;
const loadAnswerShape = () => {
  answerShape ??= import("@/lib/shared/contact/contact-schema").then(
    (schema) => schema.contactSubmissionSchema.shape,
    (error: unknown) => {
      answerShape = null; // Try again next time.
      throw error;
    },
  );
  return answerShape;
};

const TypingDots = () => (
  <span className="flex gap-1 py-1" aria-hidden>
    {[0, 1, 2].map((dot) => (
      <motion.span
        key={dot}
        className="size-1.5 rounded-full bg-graphite"
        animate={{ y: [0, -4, 0], opacity: [0.4, 1, 0.4] }}
        transition={{ duration: 0.8, repeat: Infinity, delay: dot * 0.14 }}
      />
    ))}
  </span>
);

const BubbleView = ({ bubble }: { bubble: Bubble }) => (
  <motion.div
    initial={{ opacity: 0, y: 12, scale: 0.96 }}
    animate={{ opacity: 1, y: 0, scale: 1 }}
    transition={{ duration: 0.4, ease: EASE_PRINT }}
    className={cn(
      "max-w-[85%] rounded-[1.25rem] px-4 py-3 font-glyph text-[0.98rem] leading-snug whitespace-pre-line",
      bubble.from === "host"
        ? "self-start rounded-bl-md bg-newsprint text-ink"
        : "self-end rounded-br-md bg-[color-mix(in_srgb,var(--text-primary)_70%,var(--bg-primary))] text-paper",
      bubble.tone === "error" && "bg-signal/12 text-ink ring-1 ring-signal/40",
    )}
  >
    {bubble.text}
  </motion.div>
);

/** Up to two initials from a name ("Ada Lovelace" → "AL"). */
const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

/** `host` is the site owner's name (from the content), shown as who the visitor is talking to. */
export const ChatForm = ({ form, host }: { form: Form; host: string }) => {
  const hasTopics = form.topics.length > 0;
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [typing, setTyping] = useState(false);
  const [step, setStep] = useState<Step>("name");
  const [values, setValues] = useState<Values>(EMPTY);
  const [draft, setDraft] = useState("");
  const [sendState, setSendState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [website, setWebsite] = useState("");
  const openedAt = useRef(0);
  const ids = useRef(0);
  const log = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const started = useRef(false);
  // Set once the visitor has answered: from then on the composer keeps focus from step to step.
  const engaged = useRef(false);
  // An answer being checked (the checks may still be loading): a second one waits its turn.
  const checking = useRef(false);
  const frame = useRef<HTMLDivElement>(null);
  const inView = useInView(frame, { once: true, margin: "0px 0px -20% 0px" });
  // Without motion the host answers at once: no "typing" beat, no pause for the celebration.
  const { reducedMotion } = useMotionTheme();

  const push = (bubble: Omit<Bubble, "id">) => setBubbles((list) => [...list, { ...bubble, id: ++ids.current }]);

  /** The host "types" for a beat, then says it. */
  const say = (text: string, then?: () => void) => {
    if (reducedMotion) {
      push({ from: "host", text });
      then?.();
      return;
    }
    setTyping(true);
    window.setTimeout(() => {
      setTyping(false);
      push({ from: "host", text });
      then?.();
    }, TYPING_MS);
  };

  // The greeting and the first question, once, when the chat first comes into view.
  useEffect(() => {
    if (!inView || started.current) return;
    started.current = true;
    void loadAnswerShape();
    say(form.prompts.greeting, () => say(form.prompts.name));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, when first seen
  }, [inView]);

  // The field stays usable during the "typing" beat (an answer just can't be sent then), and it is
  // focused again after each step change, since the message step swaps the input for a textarea.
  useEffect(() => {
    if (engaged.current) {
      field.current?.focus({ preventScroll: true });
    }
  }, [step]);

  // Keep the newest bubble in view.
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight, behavior: "smooth" });
  }, [bubbles, typing]);

  const ask = (next: Step, answered: Values) => {
    setStep(next);
    const prompt: Record<Step, string> = {
      name: form.prompts.name,
      email: form.prompts.email,
      topic: form.prompts.topic,
      message: form.prompts.message,
      review: form.prompts.review,
      sent: "",
    };
    say(fill(prompt[next], answered));
  };

  /** Checks one answer; returns the error text, or null when it is fine. */
  const check = async (current: Step, value: string): Promise<string | null> => {
    if (current !== "name" && current !== "email" && current !== "message") return null;
    // Checks that can't load (offline) let the answer through: POST /api/contact checks it again.
    const shape = await loadAnswerShape().catch(() => null);
    if (!shape) return null;
    if (current === "name") return shape.name.safeParse(value).success ? null : form.errors.name;
    if (current === "email") return shape.email.safeParse(value).success ? null : form.errors.email;
    if (current === "message") return shape.message.safeParse(value).success ? null : form.errors.message;
    return null;
  };

  const answer = async (value: string) => {
    if (typing || checking.current) return;
    engaged.current = true;
    checking.current = true;
    const problem = await check(step, value).finally(() => {
      checking.current = false;
    });
    push({ from: "you", text: value || "…" });
    setDraft("");
    if (problem) {
      say(problem);
      return;
    }
    const key = step as keyof Values;
    const answered = { ...values, [key]: value.trim() };
    setValues(answered);
    ask(nextStep(step, hasTopics), answered);
  };

  const send = async () => {
    if (sendState === "sending" || sendState === "done") return;
    setSendState("sending");
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          website,
          elapsedMs: openedAt.current ? Date.now() - openedAt.current : 0,
        }),
      });
      if (!response.ok) {
        setSendState("error");
        say(response.status === 429 ? form.errors.rate : form.errors.failed);
        return;
      }
      // Only now, after the server accepted it: the check and the celebration, then the thank-you.
      setSendState("done");
      window.setTimeout(
        () => {
          setStep("sent");
          say(`${fill(form.thanks.title, values)}\n${form.thanks.text}`);
        },
        reducedMotion ? 0 : THANKS_DELAY_MS,
      );
    } catch {
      setSendState("error");
      say(form.errors.failed);
    }
  };

  const restart = () => {
    setBubbles([]);
    setValues(EMPTY);
    setDraft("");
    setSendState("idle");
    openedAt.current = 0;
    say(form.prompts.name);
    setStep("name");
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (step === "review") {
      void send();
      return;
    }
    if (step !== "topic" && step !== "sent") {
      void answer(draft);
    }
  };

  const isText = step === "name" || step === "email" || step === "message";
  const placeholder =
    step === "name"
      ? form.name.placeholder
      : step === "email"
        ? form.email.placeholder
        : step === "message"
          ? form.message.placeholder
          : "";
  const fieldLabel = step === "name" ? form.name.label : step === "email" ? form.email.label : form.message.label;

  return (
    <div
      ref={frame}
      className="flex h-[min(40rem,82svh)] flex-col overflow-hidden rounded-[2rem] border border-ink/10 bg-paper shadow-[0_40px_80px_-50px_rgb(0_0_0/0.45)]"
    >
      {/* The header bar: who the visitor is talking to, with their initials as the avatar. */}
      <div className="flex items-center justify-between gap-4 border-b border-ink/10 px-5 py-4">
        <span className="flex items-center gap-3">
          <span
            aria-hidden
            className="relative grid size-11 shrink-0 place-items-center rounded-full bg-ink font-wide text-[0.8rem] font-semibold text-paper"
          >
            <span>
              {initialsOf(host)}
              <span className="text-signal">.</span>
            </span>
            {/* Online: the live dot, ringed in paper. */}
            <span className="absolute -right-1 -bottom-1 grid place-items-center rounded-full bg-paper p-[3px]">
              <StatusDot />
            </span>
          </span>
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="truncate text-label font-bold">{host}</span>
            <span className="flex flex-wrap items-center gap-x-1.5 font-technical text-[0.65rem] text-graphite uppercase">
              <span className="hidden sm:inline">{form.label}</span>
              {form.replyNote ? (
                <>
                  <span aria-hidden className="hidden sm:inline">
                    ·
                  </span>
                  <span>{form.replyNote}</span>
                </>
              ) : null}
            </span>
          </span>
        </span>
        <button
          type="button"
          onClick={restart}
          className="shrink-0 font-technical text-micro whitespace-nowrap text-graphite uppercase underline-offset-4 hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-signal"
        >
          {form.prompts.restart}
        </button>
      </div>

      {/* The conversation. It scrolls on its own: data-lenis-prevent keeps the page's smooth scroll from taking the wheel. */}
      <div
        data-lenis-prevent
        ref={log}
        role="log"
        aria-live="polite"
        className="flex flex-1 flex-col gap-2.5 overflow-y-auto px-5 py-5"
      >
        {bubbles.map((bubble) => (
          <BubbleView key={bubble.id} bubble={bubble} />
        ))}
        <AnimatePresence>
          {typing ? (
            <motion.div
              key="typing"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="self-start rounded-[1.25rem] rounded-bl-md bg-newsprint px-4 py-3"
            >
              <TypingDots />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      {/* The composer: a field for each question, quick replies for the topic, the send button at the end. */}
      <form
        noValidate
        onSubmit={onSubmit}
        onFocus={() => {
          openedAt.current ||= Date.now();
        }}
        className="border-t border-ink/10 p-3"
      >
        <input
          type="text"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden
          value={website}
          onChange={(event) => setWebsite(event.target.value)}
          className="absolute -left-[9999px] size-px opacity-0"
        />
        {isText ? (
          <div className="flex items-end gap-2">
            {step === "message" ? (
              <textarea
                ref={field}
                aria-label={fieldLabel}
                rows={2}
                maxLength={CONTACT_LIMITS.messageMax}
                placeholder={placeholder}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void answer(draft);
                  }
                }}
                className="min-h-12 flex-1 resize-none rounded-[1.25rem] bg-newsprint px-4 py-3 font-glyph text-[1rem] placeholder:text-graphite/60 focus:outline-2 focus:outline-signal"
              />
            ) : (
              <input
                ref={field}
                aria-label={fieldLabel}
                type={step === "email" ? "email" : "text"}
                autoComplete={step === "email" ? "email" : "name"}
                maxLength={step === "email" ? CONTACT_LIMITS.email : CONTACT_LIMITS.name}
                placeholder={placeholder}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                className="h-12 flex-1 rounded-full bg-newsprint px-5 font-glyph text-[1rem] placeholder:text-graphite/60 focus:outline-2 focus:outline-signal"
              />
            )}
            <button
              type="submit"
              aria-label={form.submit}
              disabled={typing}
              className="grid size-12 shrink-0 place-items-center rounded-full bg-ink text-paper transition-transform duration-300 ease-print hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal disabled:opacity-40"
            >
              ↑
            </button>
          </div>
        ) : null}

        {step === "topic" ? (
          <div role="group" aria-label={form.topicsLabel} className="flex flex-wrap gap-2 p-1">
            {form.topics.map((topic) => (
              <button
                key={topic}
                type="button"
                disabled={typing}
                onClick={() => void answer(topic)}
                className="rounded-full border border-ink/15 px-4 py-2 text-[0.85rem] font-semibold transition-colors duration-300 ease-print hover:border-ink hover:bg-ink hover:text-paper focus-visible:outline-2 focus-visible:outline-signal disabled:opacity-40"
              >
                {topic}
              </button>
            ))}
          </div>
        ) : null}

        {step === "review" ? (
          <div className="flex flex-wrap items-center justify-between gap-3 p-1">
            <span className="font-technical text-micro text-graphite uppercase">
              {values.name} · {values.email}
            </span>
            <SendButton state={sendState}>{sendState === "sending" ? form.sending : form.submit}</SendButton>
          </div>
        ) : null}

        {step === "sent" ? (
          <div className="flex justify-end p-1">
            <button
              type="button"
              onClick={restart}
              className="text-label font-bold uppercase underline underline-offset-4 hover:decoration-2"
            >
              {form.thanks.again}
            </button>
          </div>
        ) : null}
      </form>
    </div>
  );
};
