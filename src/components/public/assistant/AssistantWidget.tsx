"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { StatusDot } from "@/components/motion/StatusDot";
import { useMotionTheme } from "@/hooks/useMotionTheme";
import { EASE_PRINT } from "@/lib/motion/tokens";
import { cn } from "@/lib/shared/cn";
import type { AssistantReply } from "@/lib/shared/assistant/assistant-api";
import { ASSISTANT_LIMITS } from "@/lib/shared/assistant/assistant-limits";
import type { AssistantLink } from "@/lib/shared/assistant/engine";
import type { AssistantContent } from "@/lib/shared/content/assistant-schema";
import type { HomeSection } from "@/lib/shared/content/home-sections";
import { BotFace } from "./BotFace";
import { BotIllustration } from "./BotIllustration";
import { ShareCards } from "./ShareCards";
import { SuggestionList } from "./SuggestionList";

/*
 * The portfolio chat bot (docs/components/ASSISTANT_BUSINESS.md): a square ink
 * launcher at the bottom right that opens a print-style chat. The first open
 * shows a splash; Start opens the chat. Questions go to POST /api/assistant,
 * which answers from the portfolio's content and files the chat in the studio
 * Inbox. The thread survives a refresh in the same tab.
 */

type Bubble = {
  id: number;
  from: "bot" | "you";
  text: string;
  section?: HomeSection | null;
  /** Share cards under a bot answer (resume, contact links). */
  links?: AssistantLink[];
  tone?: "error";
};
type Chat = { chatId: string; token: string };
type Saved = { bubbles: Bubble[]; chat: Chat | null; chips: boolean; started?: boolean };

const STORAGE_KEY = "mm-assistant";
/** The shortest "typing" beat before an answer, so a fast reply still reads as one. */
const TYPING_MS = 650;

const readSaved = (): Saved | null => {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    return null;
  }
};

const writeSaved = (saved: Saved) => {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // Storage blocked (private mode): the chat simply doesn't survive a refresh.
  }
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

const CloseIcon = ({ className = "size-6" }: { className?: string }) => (
  <svg aria-hidden viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8">
    <path strokeLinecap="square" d="M6 6l12 12M18 6 6 18" />
  </svg>
);

const MinimiseIcon = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2">
    <path strokeLinecap="square" d="m6 9 6 6 6-6" />
  </svg>
);

const SendIcon = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2">
    <path strokeLinecap="square" d="M5 12h13M13 6l6 6-6 6" />
  </svg>
);

const TypingDots = ({ still }: { still: boolean }) => (
  <span className="flex gap-1 py-1" aria-hidden>
    {[0, 1, 2].map((dot) => (
      <motion.span
        key={dot}
        className="size-1.5 bg-ink"
        animate={still ? undefined : { y: [0, -4, 0], opacity: [0.4, 1, 0.4] }}
        transition={{ duration: 0.8, repeat: Infinity, delay: dot * 0.14 }}
      />
    ))}
  </span>
);

/** The square monogram tile with the live dot, as in the header. */
const Monogram = ({ owner }: { owner: string }) => (
  <span
    aria-hidden
    className="relative grid size-10 shrink-0 place-items-center bg-ink font-wide text-[0.75rem] font-semibold text-paper"
  >
    <span>
      {initialsOf(owner)}
      <span className="text-signal">.</span>
    </span>
    <span className="absolute -right-1 -bottom-1 grid place-items-center rounded-full bg-paper p-[3px]">
      <StatusDot />
    </span>
  </span>
);

const BUBBLE_LOOK = {
  bot: "self-start border border-rule bg-paper",
  you: "self-end bg-newsprint",
} as const;

type BubbleViewProps = {
  bubble: Bubble;
  sender: string;
  jump: string;
  share: AssistantContent["share"];
  still: boolean;
  onJump: () => void;
};

/** One message: a square bubble revealed with a wipe from its side, with the sender in mono under it. */
const BubbleView = ({ bubble, sender, jump, share, still, onJump }: BubbleViewProps) => {
  const fromBot = bubble.from === "bot";
  const hidden = fromBot ? "inset(0 100% 0 0)" : "inset(0 0 0 100%)";
  return (
    <motion.div
      initial={still ? { opacity: 0 } : { clipPath: hidden, opacity: 0 }}
      animate={{ clipPath: "inset(0 0% 0 0%)", opacity: 1 }}
      transition={{ duration: still ? 0.2 : 0.42, ease: EASE_PRINT }}
      className={cn(
        "flex max-w-[86%] flex-col gap-1.5",
        fromBot ? "self-start" : "items-end self-end",
        // Answers with share cards take the full width, so links and addresses fit.
        bubble.links && bubble.links.length > 0 && "w-full max-w-full",
      )}
    >
      <div
        className={cn(
          "flex flex-col gap-2 px-4 py-3 font-grotesk text-[0.95rem] leading-snug [overflow-wrap:anywhere] whitespace-pre-line text-ink",
          BUBBLE_LOOK[bubble.from],
          bubble.tone === "error" && "border-l-2 border-l-ink",
        )}
      >
        {bubble.text}
        {bubble.section ? (
          <a
            href={`#${bubble.section}`}
            onClick={onJump}
            className="self-start font-technical text-micro text-ink uppercase underline underline-offset-4 hover:decoration-2 focus-visible:outline-2 focus-visible:outline-ink"
          >
            {jump} ↓
          </a>
        ) : null}
      </div>
      {bubble.links && bubble.links.length > 0 ? <ShareCards links={bubble.links} copy={share} still={still} /> : null}
      <span className="font-technical text-[0.6rem] text-graphite uppercase">{sender}</span>
    </motion.div>
  );
};

type SplashProps = { copy: AssistantContent; still: boolean; onStart: () => void };

/** The welcome screen before a chat starts. */
const Splash = ({ copy, still, onStart }: SplashProps) => {
  const start = useRef<HTMLButtonElement>(null);
  useEffect(() => start.current?.focus({ preventScroll: true }), []);
  const rise = (delay: number) =>
    still
      ? {}
      : {
          initial: { opacity: 0, y: 12 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.48, delay, ease: EASE_PRINT },
        };
  return (
    <div
      data-lenis-prevent
      className="flex flex-1 flex-col items-center justify-center gap-6 overflow-y-auto overscroll-contain px-6 py-6 text-center"
    >
      <BotIllustration still={still} />
      <div className="flex flex-col items-center gap-3">
        <motion.p {...rise(0.35)} className="font-technical text-[0.65rem] text-graphite uppercase">
          {copy.splash.eyebrow}
        </motion.p>
        <motion.h2
          {...rise(0.42)}
          className="font-grotesk text-[1.6rem] leading-[1.05] font-extrabold tracking-[-0.01em] text-balance text-ink uppercase"
        >
          {copy.splash.title}
        </motion.h2>
        <motion.p {...rise(0.5)} className="max-w-72 text-[0.92rem] leading-relaxed text-pretty text-graphite">
          {copy.splash.body}
        </motion.p>
      </div>
      <motion.div {...rise(0.58)} className="flex flex-col items-center gap-3">
        <button
          ref={start}
          type="button"
          onClick={onStart}
          className="inline-flex min-h-12 items-center gap-2 rounded-full bg-ink px-7 text-label font-bold text-paper uppercase transition-colors hover:bg-ink/88 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ink active:scale-98"
        >
          {copy.splash.start}
          <SendIcon />
        </button>
        {copy.disclaimer ? (
          <p className="font-technical text-[0.6rem] text-graphite uppercase">{copy.disclaimer}</p>
        ) : null}
      </motion.div>
    </div>
  );
};

export const AssistantWidget = ({ copy, owner }: { copy: AssistantContent; owner: string }) => {
  const { reducedMotion } = useMotionTheme();
  const greeting: Bubble = { id: 0, from: "bot", text: copy.greeting };
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(false);
  const [started, setStarted] = useState(false);
  const [bubbles, setBubbles] = useState<Bubble[]>([greeting]);
  const [chat, setChat] = useState<Chat | null>(null);
  const [chips, setChips] = useState(true);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");
  const restored = useRef(false);
  const log = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  // Hover or focus on the launcher cheers the robot up (ASSISTANT_BUSINESS §3).
  const [cheered, setCheered] = useState(false);

  // Saved once the thread from earlier in this tab has been brought back (on first open).
  useEffect(() => {
    if (restored.current) writeSaved({ bubbles, chat, chips, started });
  }, [bubbles, chat, chips, started]);

  // Keep the newest bubble in view.
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight, behavior: reducedMotion ? "auto" : "smooth" });
  }, [bubbles, typing, open, started, reducedMotion]);

  useEffect(() => {
    if (open && started) field.current?.focus({ preventScroll: true });
  }, [open, started]);

  const show = () => {
    // The thread from earlier in this tab, read on first open so the server render never differs.
    if (!restored.current) {
      restored.current = true;
      const saved = readSaved();
      if (saved && saved.bubbles.length > 0) {
        setBubbles(saved.bubbles);
        setChat(saved.chat);
        setChips(saved.chips ?? saved.bubbles.length === 1);
        setStarted(saved.started ?? saved.bubbles.length > 1);
      }
    }
    setOpen(true);
    setSeen(true);
  };
  const hide = (refocus = true) => {
    setOpen(false);
    if (refocus) launcher.current?.focus({ preventScroll: true });
  };

  const say = (bubble: Omit<Bubble, "id">) =>
    setBubbles((list) => [...list, { ...bubble, id: Date.now() + list.length }]);

  const ask = async (raw: string) => {
    const question = raw.trim();
    if (!question || typing) return;
    setDraft("");
    setChips(false);
    say({ from: "you", text: question });
    if (question.length > ASSISTANT_LIMITS.question) {
      say({ from: "bot", text: copy.errors.tooLong, tone: "error" });
      return;
    }
    setTyping(true);
    const [response] = await Promise.all([
      fetch("/api/assistant", {
        method: "POST",
        headers: { "content-type": "application/json", "x-page-referrer": document.referrer.slice(0, 300) },
        body: JSON.stringify({ question, ...chat }),
      }).catch(() => null),
      wait(reducedMotion ? 0 : TYPING_MS),
    ]);
    const body = (await response?.json().catch(() => null)) as { ok: boolean; data: AssistantReply } | null;
    setTyping(false);
    if (!response?.ok || !body?.ok) {
      // No response at all means the request never reached the site: the visitor is offline.
      const text = !response
        ? copy.errors.offline
        : response.status === 429
          ? copy.errors.rate
          : response.status === 400
            ? copy.errors.tooLong
            : copy.errors.failed;
      say({ from: "bot", text, tone: "error" });
      return;
    }
    const { chatId, token, answer } = body.data;
    setChat({ chatId, token });
    say({ from: "bot", text: answer.body, section: answer.section, links: answer.links });
    setChips(answer.suggestions);
  };

  /** A new chat, back on the splash. */
  const restart = () => {
    setBubbles([greeting]);
    setChat(null);
    setChips(true);
    setDraft("");
    setStarted(false);
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void ask(draft);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      hide();
    }
  };

  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-30 flex flex-col items-end gap-4 sm:right-6 sm:bottom-6 print:hidden">
      <AnimatePresence>
        {open ? (
          <motion.div
            key="panel"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
            transition={{ duration: 0.3, ease: EASE_PRINT }}
            className="pointer-events-auto relative mr-1.5 mb-1.5"
          >
            {/* The offset ink plate: print-style depth from overlap, not a shadow. */}
            <span aria-hidden className="absolute inset-0 translate-x-1.5 translate-y-1.5 bg-ink" />
            <section
              role="dialog"
              aria-label={copy.title}
              onKeyDown={onKeyDown}
              className="relative flex h-[min(36rem,calc(100svh-10rem))] w-[min(24rem,calc(100vw-2.5rem))] flex-col overflow-hidden border border-rule bg-paper text-ink"
            >
              <header className="flex items-center justify-between gap-3 border-b border-rule px-3 py-3">
                <button
                  type="button"
                  onClick={() => hide()}
                  aria-label={copy.close}
                  className="grid size-9 shrink-0 place-items-center text-ink transition-colors hover:bg-newsprint focus-visible:outline-2 focus-visible:outline-ink"
                >
                  <MinimiseIcon />
                </button>
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex min-w-0 flex-col items-end gap-0.5 text-right">
                    <span className="font-technical text-[0.6rem] leading-tight text-graphite uppercase">
                      {copy.status}
                    </span>
                    <span className="text-label leading-tight font-bold">{copy.title}</span>
                  </span>
                  <Monogram owner={owner} />
                </span>
              </header>

              {started ? (
                <>
                  <div
                    ref={log}
                    data-lenis-prevent
                    aria-live="polite"
                    className="flex flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 py-4"
                  >
                    {bubbles.map((bubble) => (
                      <BubbleView
                        key={bubble.id}
                        bubble={bubble}
                        sender={bubble.from === "bot" ? copy.title : copy.you}
                        jump={copy.jump}
                        share={copy.share}
                        still={reducedMotion}
                        onJump={() => hide(false)}
                      />
                    ))}
                    {typing ? (
                      <div className="self-start border border-rule bg-paper px-4 py-3">
                        <span className="sr-only">{copy.typing}</span>
                        <TypingDots still={reducedMotion} />
                      </div>
                    ) : null}
                    {chips && !typing && copy.suggestions.length > 0 ? (
                      <SuggestionList
                        label={copy.suggestionsLabel}
                        suggestions={copy.suggestions}
                        still={reducedMotion}
                        onAsk={(question) => void ask(question)}
                      />
                    ) : null}
                  </div>

                  <form onSubmit={onSubmit} className="flex flex-col gap-2 border-t border-rule p-3">
                    <div className="flex items-stretch">
                      <input
                        ref={field}
                        type="text"
                        value={draft}
                        maxLength={ASSISTANT_LIMITS.question}
                        onChange={(event) => setDraft(event.target.value)}
                        placeholder={copy.placeholder}
                        aria-label={copy.placeholder}
                        autoComplete="off"
                        className="h-11 min-w-0 flex-1 border border-r-0 border-rule bg-newsprint px-4 font-grotesk text-[1rem] placeholder:text-graphite/60 focus:outline-2 focus:-outline-offset-2 focus:outline-ink"
                      />
                      <button
                        type="submit"
                        disabled={typing || draft.trim().length === 0}
                        aria-label={copy.send}
                        className="grid size-11 shrink-0 place-items-center bg-ink text-paper transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink active:scale-98 disabled:opacity-40"
                      >
                        <SendIcon />
                      </button>
                    </div>
                    <div className="flex items-baseline justify-between gap-3 px-1">
                      <p className="font-technical text-[0.6rem] text-graphite uppercase">{copy.disclaimer}</p>
                      <button
                        type="button"
                        onClick={restart}
                        className="shrink-0 font-technical text-[0.6rem] text-ink uppercase underline underline-offset-4 hover:decoration-2 focus-visible:outline-2 focus-visible:outline-ink"
                      >
                        {copy.restart}
                      </button>
                    </div>
                  </form>
                </>
              ) : (
                <Splash copy={copy} still={reducedMotion} onStart={() => setStarted(true)} />
              )}
            </section>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="pointer-events-auto flex items-center gap-3">
        {!seen && !open ? (
          <button
            type="button"
            onClick={show}
            className="hidden border border-rule bg-paper px-4 py-2 font-technical text-[0.7rem] text-ink uppercase transition-colors hover:bg-newsprint focus-visible:outline-2 focus-visible:outline-ink sm:block"
          >
            {copy.launcher.label}
          </button>
        ) : null}
        {/* A paper tile on an offset ink plate: hover lifts it off the plate, press pushes it down. */}
        <span className="relative">
          <span aria-hidden className="absolute inset-0 translate-x-1 translate-y-1 bg-ink" />
          <button
            ref={launcher}
            type="button"
            onClick={() => (open ? hide() : show())}
            onPointerEnter={() => setCheered(true)}
            onPointerLeave={() => setCheered(false)}
            onFocus={() => setCheered(true)}
            onBlur={() => setCheered(false)}
            aria-expanded={open}
            aria-label={open ? copy.launcher.close : copy.launcher.open}
            className="relative grid size-14 place-items-center border border-rule bg-paper text-ink transition-transform duration-300 ease-print focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink motion-safe:hover:-translate-x-0.5 motion-safe:hover:-translate-y-0.5 motion-safe:active:translate-x-1 motion-safe:active:translate-y-1"
          >
            <AnimatePresence initial={false} mode="popLayout">
              <motion.span
                key={open ? "close" : "bot"}
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, rotate: -90, scale: 0.6 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, rotate: 90, scale: 0.6 }}
                transition={{ duration: 0.24, ease: EASE_PRINT }}
                className="grid place-items-center"
              >
                {open ? <CloseIcon /> : <BotFace still={reducedMotion} excited={cheered} />}
              </motion.span>
            </AnimatePresence>
          </button>
        </span>
      </div>
    </div>
  );
};
