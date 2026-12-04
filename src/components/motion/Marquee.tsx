"use client";

import { motion, useAnimationFrame, useMotionValue, useTransform } from "motion/react";
import { Fragment, useRef, type ReactNode } from "react";
import { usePreviewMode } from "@/components/public/preview-mode";
import { useMotionTheme } from "@/hooks/useMotionTheme";
import { useScrollVelocity } from "@/hooks/useScrollVelocity";
import { cn } from "@/lib/shared/cn";

type MarqueeProps = {
  /** One unit of the band; repeated to fill the width. */
  children: ReactNode;
  /** The text a screen reader should hear once (the band itself is hidden from assistive tech). */
  label: string;
  /** Drift in % of one copy per second at rest. */
  baseSpeed?: number;
  /** Units per copy; raise it if one copy is narrower than the viewport. */
  repeat?: number;
  className?: string;
};

/** Wraps `value` into [min, max). */
const wrap = (min: number, max: number, value: number) => {
  const range = max - min;
  return ((((value - min) % range) + range) % range) + min;
};

const VELOCITY_TO_BOOST = { input: [0, 1000], output: [0, 5] };

/** Where an outlined word is held in Content Forge's preview: this share of the band in from its left edge. */
const HOLD_AT = 0.1;

/**
 * The tape position (in %) that holds the outlined word in view, or null when nothing in the band is
 * outlined. Only the first copy is ever outlined, so the position stays inside the first half.
 */
const heldOffset = (band: HTMLElement, tape: HTMLElement): number | null => {
  const hit = tape.querySelector("[data-cf-hit]");
  if (!hit || tape.offsetWidth === 0) return null;
  const into = hit.getBoundingClientRect().left - tape.getBoundingClientRect().left;
  const offset = ((band.clientWidth * HOLD_AT - into) / tape.offsetWidth) * 100;
  return Math.min(-0.01, Math.max(-49.99, offset));
};

/**
 * Infinite ticker tape. Drifts left at rest; scrolling speeds it up, and
 * scrolling back up reverses it. Two identical copies wrap seamlessly at -50%.
 * Static under reduced motion.
 */
export const Marquee = ({ children, label, baseSpeed = 2, repeat = 4, className }: MarqueeProps) => {
  const { reducedMotion } = useMotionTheme();
  const preview = usePreviewMode();
  const band = useRef<HTMLDivElement>(null);
  const tape = useRef<HTMLDivElement>(null);
  const offset = useMotionValue(0);
  const velocity = useScrollVelocity();
  const boost = useTransform(velocity, VELOCITY_TO_BOOST.input, VELOCITY_TO_BOOST.output, { clamp: false });
  const direction = useRef(-1);
  const x = useTransform(offset, (value) => `${wrap(-50, 0, value)}%`);

  useAnimationFrame((_, deltaMs) => {
    // Content Forge's preview: a word being edited stops the tape, in view.
    const held = preview && band.current && tape.current ? heldOffset(band.current, tape.current) : null;
    if (held !== null) {
      offset.set(held);
      return;
    }
    if (reducedMotion) {
      return;
    }
    const factor = boost.get();
    if (factor < 0) {
      direction.current = 1;
    } else if (factor > 0) {
      direction.current = -1;
    }
    offset.set(offset.get() + direction.current * baseSpeed * (deltaMs / 1000) * (1 + Math.abs(factor)));
  });

  // Every repeat after the first is a duplicate (`data-cf-copy`), so the editor's preview outlines one.
  const copy = (clone: boolean) => (
    <div data-cf-copy={clone || undefined} className="flex shrink-0 items-center">
      {Array.from({ length: repeat }, (_, index) =>
        index === 0 ? (
          <Fragment key={index}>{children}</Fragment>
        ) : (
          <span key={index} data-cf-copy className="contents">
            {children}
          </span>
        ),
      )}
    </div>
  );

  return (
    <div ref={band} className={cn("relative overflow-hidden whitespace-nowrap", className)}>
      <span className="sr-only">{label}</span>
      <motion.div ref={tape} aria-hidden className="flex w-max" style={{ x }}>
        {copy(false)}
        {copy(true)}
      </motion.div>
    </div>
  );
};
