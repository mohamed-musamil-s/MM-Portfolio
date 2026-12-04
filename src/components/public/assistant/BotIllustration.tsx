"use client";

import { motion } from "motion/react";
import { EASE_PRINT } from "@/lib/motion/tokens";

/*
 * The chat bot's splash art (docs/components/ASSISTANT_BUSINESS.md §3): a paper
 * speech bubble with a face over a smaller ink bubble that is typing, sparkle
 * marks and a halftone field. Print palette only; the tongue is the one orange.
 * Drops in once, then blinks and types; static under reduced motion.
 */

/** Long arcs with a tail, so each bubble is one closed outline. */
const BIG_BUBBLE = "M66.3 101.6A40 40 0 1 0 45.4 84L36 110Z";
const SMALL_BUBBLE = "M158.8 70A24 24 0 1 0 146.2 80.6L168 92Z";

const SPARKLE = "M0 -6C0.6 -1.2 1.2 -0.6 6 0C1.2 0.6 0.6 1.2 0 6C-0.6 1.2 -1.2 0.6 -6 0C-1.2 -0.6 -0.6 -1.2 0 -6Z";

const SPARKLES = [
  { x: 34, y: 30, scale: 0.9 },
  { x: 176, y: 24, scale: 0.7 },
  { x: 182, y: 104, scale: 0.55 },
  { x: 112, y: 14, scale: 0.5 },
] as const;

const DOTS = [
  { x: 22, y: 64 },
  { x: 128, y: 112 },
  { x: 190, y: 66 },
  { x: 60, y: 14 },
] as const;

/** A 6 × 4 halftone field behind the bubbles. */
const HALFTONE = Array.from({ length: 24 }, (_, index) => ({
  x: 104 + (index % 6) * 9,
  y: 98 + Math.floor(index / 6) * 9,
}));

const TYPING_DOTS = [128, 138, 148] as const;

export const BotIllustration = ({ still }: { still: boolean }) => {
  const drop = (delay: number) =>
    still
      ? {}
      : {
          initial: { opacity: 0, y: -18 },
          animate: { opacity: 1, y: 0 },
          transition: { type: "spring" as const, stiffness: 320, damping: 18, delay },
        };

  return (
    <svg aria-hidden viewBox="0 0 200 132" className="pointer-events-none h-auto w-full max-w-60 overflow-visible">
      {/* Halftone field and ground rules. */}
      <g className="fill-ink/12">
        {HALFTONE.map((dot) => (
          <circle key={`${dot.x}-${dot.y}`} cx={dot.x} cy={dot.y} r={1.6} />
        ))}
      </g>
      <g className="stroke-ink/25" strokeWidth={1} strokeLinecap="round">
        <path d="M30 126H88M98 126H118M24 120H44" />
      </g>

      {/* The visitor's bubble, typing. */}
      <motion.g {...drop(0.18)}>
        <path d={SMALL_BUBBLE} transform="translate(4 4)" className="fill-ink" />
        <path d={SMALL_BUBBLE} className="fill-ink stroke-ink" strokeWidth={2} strokeLinejoin="round" />
        {TYPING_DOTS.map((cx, index) => (
          <motion.circle
            key={cx}
            cx={cx}
            cy={58}
            r={2.8}
            className="fill-paper"
            animate={still ? undefined : { y: [0, -3, 0] }}
            transition={{
              duration: 0.9,
              repeat: Infinity,
              repeatDelay: 0.6,
              delay: 0.9 + index * 0.15,
              ease: EASE_PRINT,
            }}
          />
        ))}
      </motion.g>

      {/* The bot's bubble: an offset ink plate behind a paper bubble with a face. */}
      <motion.g {...drop(0)}>
        <path d={BIG_BUBBLE} transform="translate(5 5)" className="fill-ink" />
        <path d={BIG_BUBBLE} className="fill-paper stroke-ink" strokeWidth={2} strokeLinejoin="round" />
        <motion.g
          style={{ transformOrigin: "80px 58px", transformBox: "view-box" }}
          animate={still ? undefined : { scaleY: [1, 1, 0.1, 1] }}
          transition={{ duration: 3.6, times: [0, 0.92, 0.96, 1], repeat: Infinity, delay: 1.2 }}
        >
          <ellipse cx={67} cy={58} rx={3.4} ry={4.6} className="fill-ink" />
          <ellipse cx={93} cy={58} rx={3.4} ry={4.6} className="fill-ink" />
        </motion.g>
        <path d="M68 70Q80 86 92 70Z" className="fill-ink stroke-ink" strokeWidth={2} strokeLinejoin="round" />
        <ellipse cx={80} cy={77} rx={5} ry={3} className="fill-signal" />
      </motion.g>

      {/* Sparkles and dots pop in one after another. */}
      {SPARKLES.map((sparkle, index) => (
        <g key={`${sparkle.x}-${sparkle.y}`} transform={`translate(${sparkle.x} ${sparkle.y}) scale(${sparkle.scale})`}>
          <motion.path
            d={SPARKLE}
            className="fill-ink"
            initial={still ? false : { scale: 0, rotate: -45 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ duration: 0.48, delay: 0.45 + index * 0.08, ease: EASE_PRINT }}
          />
        </g>
      ))}
      {DOTS.map((dot, index) => (
        <motion.circle
          key={`${dot.x}-${dot.y}`}
          cx={dot.x}
          cy={dot.y}
          r={2}
          className="fill-ink/40"
          initial={still ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.24, delay: 0.6 + index * 0.06 }}
        />
      ))}
    </svg>
  );
};
