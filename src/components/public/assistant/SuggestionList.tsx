"use client";

import { motion } from "motion/react";
import { EASE_PRINT } from "@/lib/motion/tokens";
import type { AssistantContent } from "@/lib/shared/content/assistant-schema";

/*
 * The chat bot's quick questions as a numbered index (ASSISTANT_BUSINESS §3):
 * `01  Label  →` rows between hairlines. Hover and focus wipe the row to ink;
 * the text inverts through mix-blend-difference, so no colour is animated.
 */

const ArrowIcon = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2">
    <path strokeLinecap="square" d="M5 12h13M13 6l6 6-6 6" />
  </svg>
);

type SuggestionListProps = {
  label: string;
  suggestions: AssistantContent["suggestions"];
  still: boolean;
  onAsk: (question: string) => void;
};

export const SuggestionList = ({ label, suggestions, still, onAsk }: SuggestionListProps) => (
  <nav aria-label={label} className="flex flex-col gap-2 pt-2">
    <p className="font-technical text-[0.65rem] text-graphite uppercase">{label}</p>
    <ol className="flex flex-col border-t border-rule">
      {suggestions.map((suggestion, index) => (
        <motion.li
          key={suggestion.label}
          className="border-b border-rule"
          initial={still ? false : { opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.24, delay: index * 0.05, ease: EASE_PRINT }}
        >
          <button
            type="button"
            onClick={() => onAsk(suggestion.question)}
            className="group relative flex w-full items-center gap-3 overflow-hidden px-2 py-2.5 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink"
          >
            <span
              aria-hidden
              className="absolute inset-0 origin-left scale-x-0 bg-ink transition-transform duration-300 ease-print group-hover:scale-x-100 group-focus-visible:scale-x-100 motion-reduce:transition-none"
            />
            <span className="relative flex w-full items-center gap-3 text-paper mix-blend-difference">
              <span className="font-technical text-[0.7rem] tabular-nums">{String(index + 1).padStart(2, "0")}</span>
              <span className="min-w-0 flex-1 truncate text-[0.9rem] font-semibold">{suggestion.label}</span>
              <span className="transition-transform duration-300 ease-print group-hover:translate-x-1 motion-reduce:transition-none">
                <ArrowIcon />
              </span>
            </span>
          </button>
        </motion.li>
      ))}
    </ol>
  </nav>
);
