"use client";

import { MotionConfig, MotionGlobalConfig } from "motion/react";
import { useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { MotionContext, type MotionContextValue } from "@/lib/motion/motion-context";
import { MOTION_THEMES, PORTFOLIO_MOTION, type MotionTheme } from "@/lib/motion/tokens";

type MotionProviderProps = {
  theme: MotionTheme;
  /** Lenis inertial scroll. Defaults to on for the portfolio, off for the studio. */
  smoothScroll?: boolean;
  children: ReactNode;
};

/** Lenis and GSAP arrive after hydration, in their own chunks, so neither delays the first paint (docs/progress.md). */
const loadSmoothScroll = () => Promise.all([import("lenis"), import("@/lib/motion/gsap")]);

/**
 * Lenis drives scrolling from GSAP's ticker so ScrollTrigger and Lenis share
 * one animation frame; otherwise scrubbed parallax lags a frame behind.
 */
const useSmoothScroll = (enabled: boolean) => {
  useEffect(() => {
    if (!enabled) {
      return;
    }
    let stop: (() => void) | null = null;
    let cancelled = false;

    void loadSmoothScroll().then(([{ default: Lenis }, { gsap, ScrollTrigger }]) => {
      if (cancelled) {
        return;
      }
      // A slightly softer catch-up than the default (0.1) for a calmer glide; touch keeps the platform's own
      // momentum scrolling, which is smoother on phones than an emulated one.
      const lenis = new Lenis({
        autoRaf: false,
        lerp: 0.085,
        smoothWheel: true,
        syncTouch: false,
        wheelMultiplier: 0.95,
        anchors: { offset: -72 },
      });
      const tick = (seconds: number) => lenis.raf(seconds * 1000);

      lenis.on("scroll", ScrollTrigger.update);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);

      stop = () => {
        gsap.ticker.remove(tick);
        gsap.ticker.lagSmoothing(500, 33);
        lenis.destroy();
      };
    });

    return () => {
      cancelled = true;
      stop?.();
    };
  }, [enabled]);
};

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

const watchReducedMotion = (onChange: () => void) => {
  const query = window.matchMedia(REDUCED_MOTION_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

/**
 * The OS reduced-motion setting, safe for hydration: the server can't know it, so the server
 * render and the hydration render both say "no"; React then re-renders with the real value.
 * (motion's own useReducedMotion reads it on the first client render, which made every
 * component that renders differently under reduced motion mismatch the server HTML.)
 */
const usePrefersReducedMotion = () =>
  useSyncExternalStore(
    watchReducedMotion,
    () => window.matchMedia(REDUCED_MOTION_QUERY).matches,
    () => false,
  );

/**
 * Root of every animated subtree. Supplies the theme's motion tokens, makes
 * `motion` honour the OS reduced-motion setting, and runs smooth scroll.
 * Mount one per surface: `theme="portfolio"` in the public shell,
 * `theme="studio"` in the studio layout.
 */
/**
 * With motion switched off for the portfolio (PORTFOLIO_MOTION), every animation the motion library
 * would run completes at once and the page tells its CSS to drop transitions and keyframes
 * (`html[data-motion="off"]` in globals.css). Undone when the surface unmounts (e.g. into the studio).
 */
const useMotionOff = (off: boolean) => {
  useEffect(() => {
    if (!off) {
      return;
    }
    const skipped = MotionGlobalConfig.skipAnimations;
    MotionGlobalConfig.skipAnimations = true;
    document.documentElement.dataset.motion = "off";
    return () => {
      MotionGlobalConfig.skipAnimations = skipped;
      delete document.documentElement.dataset.motion;
    };
  }, [off]);
};

export const MotionProvider = ({ theme, smoothScroll = theme === "portfolio", children }: MotionProviderProps) => {
  const motionOff = theme === "portfolio" && !PORTFOLIO_MOTION;
  const reducedMotion = usePrefersReducedMotion() || motionOff;
  const tokens = MOTION_THEMES[theme];

  useMotionOff(motionOff);
  useSmoothScroll(smoothScroll && !reducedMotion);

  const value = useMemo<MotionContextValue>(() => ({ theme, tokens, reducedMotion }), [theme, tokens, reducedMotion]);

  return (
    <MotionContext value={value}>
      <MotionConfig
        reducedMotion={motionOff ? "always" : "user"}
        transition={{ duration: tokens.duration.base, ease: tokens.ease }}
      >
        {children}
      </MotionConfig>
    </MotionContext>
  );
};
