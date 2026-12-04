"use client";

import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { usePointerParallax } from "@/hooks/usePointerParallax";
import { useMotionTheme } from "@/hooks/useMotionTheme";

type ErrorCodeProps = { label: string; code: string };

/** Long, soft deceleration: nothing snaps. */
const EASE = [0.16, 1, 0.3, 1] as const;
/** The pen: slow in, slow out. */
const DRAW_EASE = [0.65, 0, 0.35, 1] as const;
const DRAW_SECONDS = 1.6;
const STAGGER = 0.22;
/** Digits are set at this size inside their SVGs, so 1 unit = 1/100 em. */
const UNITS = 100;
/** The tracking of the original lettering (-0.06em), kept between the drawn digits. */
const TRACKING = -6;
/** Longer than any digit's outline at UNITS, so a dash offset of DASH hides it all. */
const DASH = 700;
const STROKE = 1.4;
/** One float cycle (up and back) of the idle wave, how far a digit floats, and each digit's head start. */
const FLOAT_SECONDS = 4.2;
const FLOAT_EM = 0.03;
const WAVE_SECONDS = 0.45;

/** Each digit's ink box (at UNITS) and the space before it. */
type Glyph = { left: number; right: number; gap: number };
type Layout = { glyphs: Glyph[]; ascent: number; descent: number };

/** Measures the digits' ink in the font they are drawn in. */
const measure = (code: string[], text: SVGTextElement): Layout | null => {
  const pen = document.createElement("canvas").getContext("2d");
  if (!pen) return null;
  const style = getComputedStyle(text);
  pen.font = `${style.fontStyle} ${style.fontWeight} ${UNITS}px ${style.fontFamily}`;
  let ascent = 0;
  let descent = 0;
  let previous: { advance: number; right: number } | null = null;
  const glyphs = code.map((digit) => {
    const m = pen.measureText(digit);
    ascent = Math.max(ascent, m.actualBoundingBoxAscent);
    descent = Math.max(descent, m.actualBoundingBoxDescent);
    const left = m.actualBoundingBoxLeft;
    const right = m.actualBoundingBoxRight;
    // Ink-to-ink space the tracked lettering had: previous advance + tracking, minus both side overhangs.
    const gap = previous ? previous.advance + TRACKING - previous.right - left : 0;
    previous = { advance: m.width, right };
    return { left, right, gap };
  });
  return { glyphs, ascent, descent };
};

/**
 * The large "Error 404" graphic (docs/screens/NOT_FOUND_BUSINESS.md §5).
 *   enter   the label slides in as its orange rule draws; each digit is drawn
 *           as an outline (a pen tracing every contour), then fills in solid;
 *           the orange full stop drops in last and lands with a soft bounce
 *   idle    the digits float in a slow wave; the full stop bobs and swells a little
 *   pointer the digits lean toward the cursor, the full stop a little further
 * The digits are SVG text so their outlines can be drawn; they are measured
 * once the font is in, so they keep the lettering's size and spacing.
 * Exposed to assistive tech as one image with the text "<label> <code>".
 * Reduced motion: shown at once, still.
 */
export const ErrorCode = ({ label, code }: ErrorCodeProps) => {
  const { reducedMotion } = useMotionTheme();
  const digits = [...code];
  const start = reducedMotion ? false : undefined;
  const probe = useRef<SVGTextElement>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const row = usePointerParallax(10);
  const stop = usePointerParallax(18);
  const drawn = 0.2 + (digits.length - 1) * STAGGER + DRAW_SECONDS;

  useEffect(() => {
    let live = true;
    void document.fonts.ready.then(() => {
      if (live && probe.current) setLayout(measure([...code], probe.current));
    });
    return () => {
      live = false;
    };
  }, [code]);

  const height = layout ? layout.ascent + layout.descent : 0;

  return (
    <div role="img" aria-label={`${label} ${code}`} className="flex flex-col gap-2 lg:items-end">
      <motion.span
        aria-hidden
        className="flex items-center gap-3 font-technical text-micro text-graphite uppercase"
        initial={start ?? { opacity: 0, x: -12 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.9, ease: EASE }}
      >
        <motion.span
          className="h-px w-8 origin-left bg-signal"
          initial={start ?? { scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.9, ease: EASE, delay: 0.1 }}
        />
        {label}
      </motion.span>
      <motion.span
        aria-hidden
        style={{ x: row.x, y: row.y }}
        className="relative flex items-end text-[clamp(6rem,22vw,13rem)] leading-[0.8] font-extrabold lg:text-[min(18vw,32svh)]"
      >
        {/* Measures the font; never shown. */}
        <svg className="absolute size-0 overflow-hidden">
          <text ref={probe} fontSize={UNITS}>
            {code}
          </text>
        </svg>

        {layout ? (
          digits.map((digit, index) => {
            const glyph = layout.glyphs[index];
            if (!glyph) return null;
            const width = glyph.left + glyph.right;
            const delay = 0.2 + index * STAGGER;
            return (
              <motion.span
                key={index}
                className="block"
                style={{ marginLeft: `${glyph.gap / UNITS}em` }}
                animate={reducedMotion ? undefined : { y: ["0em", `-${FLOAT_EM}em`, "0em"] }}
                transition={{
                  duration: FLOAT_SECONDS,
                  ease: "easeInOut",
                  repeat: Infinity,
                  delay: drawn + 0.6 + index * WAVE_SECONDS,
                }}
              >
                <svg
                  viewBox={`${-glyph.left} ${-layout.ascent} ${width} ${height}`}
                  className="block overflow-visible"
                  style={{ width: `${width / UNITS}em`, height: `${height / UNITS}em` }}
                >
                  <motion.text
                    fontSize={UNITS}
                    fill="currentColor"
                    stroke="currentColor"
                    strokeWidth={STROKE}
                    strokeLinejoin="round"
                    strokeDasharray={`${DASH} ${DASH}`}
                    initial={start ?? { strokeDashoffset: DASH, fillOpacity: 0, strokeOpacity: 1 }}
                    animate={{ strokeDashoffset: 0, fillOpacity: 1, strokeOpacity: 0 }}
                    transition={{
                      strokeDashoffset: { duration: DRAW_SECONDS, ease: DRAW_EASE, delay },
                      fillOpacity: { duration: 0.7, ease: "easeOut", delay: delay + DRAW_SECONDS * 0.7 },
                      strokeOpacity: { duration: 0.6, ease: "easeOut", delay: delay + DRAW_SECONDS + 0.1 },
                    }}
                  >
                    {digit}
                  </motion.text>
                </svg>
              </motion.span>
            );
          })
        ) : (
          // Holds the row's height until the digits are measured.
          <span className="invisible">{code}</span>
        )}

        {layout ? (
          <motion.span style={{ x: stop.x, y: stop.y }} className="mb-[0.06em] ml-[0.04em] block shrink-0">
            <motion.span
              className="block size-[0.16em]"
              initial={start ?? { y: "-3em", opacity: 0 }}
              animate={{ y: "0em", opacity: 1 }}
              transition={{
                y: { type: "spring", stiffness: 170, damping: 13, mass: 0.9, delay: drawn },
                opacity: { duration: 0.3, delay: drawn },
              }}
            >
              <motion.span
                className="block size-full rounded-full bg-signal"
                animate={reducedMotion ? undefined : { y: ["0em", "-0.05em", "0em"], scale: [1, 1.08, 1] }}
                transition={{
                  duration: FLOAT_SECONDS,
                  ease: "easeInOut",
                  repeat: Infinity,
                  delay: drawn + 0.6 + digits.length * WAVE_SECONDS,
                }}
              />
            </motion.span>
          </motion.span>
        ) : null}
      </motion.span>
    </div>
  );
};
