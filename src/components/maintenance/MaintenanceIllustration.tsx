"use client";

import { Fragment, useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useMotionTheme } from "@/hooks/useMotionTheme";
import { gsap, useGSAP } from "@/lib/motion/gsap";
import { cn } from "@/lib/shared/cn";
import type { IllustrationScene, MaintenanceContent } from "@/lib/shared/content/maintenance-schema";
import { useSharedLiveCheck } from "./LiveCheckProvider";

/*
 * Maintenance film (docs/screens/MAINTENANCE_BUSINESS.md §5): a vertical
 * showreel cut like a designer's portfolio reel. One GSAP timeline, looping;
 * the orange dot is the protagonist from first frame to last.
 *
 *   opening    the new version, huge; the dot drops into a counter and
 *              paints it orange; a line under it
 *   intro      the first word huge, the dot as its i's tittle; then the whole
 *              line blurs in and the dot becomes its full stop
 *   steps      one per DB step: kicker, the verb huge, the rest light, and:
 *                manage     a settings card: toggle, slider, stat, chart, button
 *                construct  eight dots land; frames and blocks build a screen
 *                content    the last word as a wordmark, the dot as its "o"
 *                redesign   a mark drawn on crosshair guides, two dots on them
 *                upgrade    a dense field of dots; old version counts to new
 *   finale     a halftone portrait of dots; two closing lines
 *   signature  the name and the tags
 *   loop       the dot drops away and it starts again
 *
 * Every scene plays on the page itself (the card is transparent; no dark
 * scenes): ink type and dots, the orange dot. Text sizes are in
 * container units, so the film scales like a video. Every word comes from the
 * DB. Reduced motion: paused on the finale. A status check rings the dot.
 */

type Illustration = MaintenanceContent["illustration"];
type Point = { x: number; y: number; r: number };
type DotLayers = { field: number; fieldOut: number; ht: number; htOut: number; htDim: number };

/** Tailwind's `lg`: where the maintenance layout gets its second column. */
const FILM_FROM = "(min-width: 64rem)";
/** The film's frame, 4:5 (a poster, not a phone), in SVG units. */
const W = 400;
const H = 500;
/** The dot's radius at scale 1. */
const DOT_R = 9;
/** Seconds each step holds the screen. */
const STEP_SECONDS: Record<IllustrationScene, number> = {
  manage: 4.4,
  construct: 3.8,
  content: 3.4,
  redesign: 3.8,
  upgrade: 4.2,
};
/** The upgrade field: rows of dots with a hole for the counter. */
const FIELD = { gap: 15, x0: 7.5, y0: 10, r: 2.7, hole: { x0: 30, x1: 370, y0: 180, y1: 330 } } as const;
const FIELD_COLS = Math.floor((W - FIELD.x0) / FIELD.gap) + 1;
const FIELD_ROWS = Math.floor((H - FIELD.y0) / FIELD.gap) + 1;
/** Halftone grid (one dot every 8 units, centred on 4 + 8n) and where the portrait sits on it. */
const HT = { gap: 8, rMax: 4.2, rBg: 0.8, portrait: { x: 60, y: 8, w: 280 } } as const;
const HT_COLS = Math.ceil(W / HT.gap);
const HT_ROWS = Math.ceil(H / HT.gap);
/** Where the upgrade scene's dot sits: on a field dot, below the counter. */
const FIELD_SPOT = { x: FIELD.x0 + 19 * FIELD.gap, y: FIELD.y0 + 24 * FIELD.gap } as const;
/** The manage and construct artwork is drawn in its own coordinates and moved into the frame by these offsets. */
const MANAGE_AT = { x: 20, y: -62 } as const;
const CONSTRUCT_AT = { x: 20, y: -72 } as const;
const placed = (x: number, y: number, offset: { x: number; y: number }) => ({ x: x + offset.x, y: y + offset.y });
/** The construct scene's eight dots; the orange dot takes the one at RED_CORNER. */
const CORNERS = [
  [98, 250],
  [262, 250],
  [98, 304],
  [262, 304],
  [98, 448],
  [262, 448],
  [98, 502],
  [262, 502],
] as const;
const RED_CORNER = 5;
/** Settings card (manage). */
const CARD = {
  toggle: { x: 258, y: 262 },
  slider: { x0: 92, x1: 268, y: 330, from: 150, to: 236 },
  button: { x: 180, y: 494 },
};
/** Redesign: the guides cross at TOP; the twin dot sits on the vertical guide below the mark. */
const MARK = { top: { x: 200, y: 200 }, twin: { x: 200, y: 384 }, r: 16 } as const;
/** Glyphs with a counter the dot can paint. */
const COUNTER_GLYPH = /[0689ABDOPQRabdegopq]/;
const TAU = Math.PI * 2;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const easeOut = (value: number) => 1 - (1 - value) * (1 - value);

/** "Redesign the UI" → { verb: "redesign", rest: "the UI" }. */
const splitLabel = (label: string) => {
  const [verb = "", ...rest] = label.trim().split(/\s+/);
  return { verb: verb.toLowerCase(), rest: rest.join(" ") };
};

const lastIndexOf = (chars: string[], pattern: RegExp) => {
  for (let index = chars.length - 1; index >= 0; index -= 1) {
    if (pattern.test(chars[index] ?? "")) return index;
  }
  return -1;
};

type Mark = { at: number; attr: "data-counter" | "data-tittle" | "data-o"; char?: string; hidden?: boolean };

/** Text set letter by letter (each can move on its own); words stay unbroken. */
const Letters = ({ text, mark }: { text: string; mark?: Mark }) => {
  const words = text.split(" ").map((word) => Array.from(word));
  /** Index of each word's first letter in the whole text (spaces count as one). */
  const starts = words.map((_, w) => words.slice(0, w).reduce((sum, chars) => sum + chars.length + 1, 0));
  return (
    <>
      {words.map((chars, w) => {
        const start = starts[w] ?? 0;
        return (
          <Fragment key={w}>
            {w > 0 ? " " : null}
            <span className="inline-block whitespace-nowrap">
              {chars.map((char, c) => {
                const marked = mark?.at === start + c;
                const attrs: Record<string, string> = marked ? { [mark.attr]: "" } : {};
                if (!(marked && mark.hidden)) attrs["data-letter"] = "";
                return (
                  <span
                    key={c}
                    {...attrs}
                    className="inline-block"
                    style={marked && mark.hidden ? { opacity: 0 } : undefined}
                  >
                    {marked && mark.char ? mark.char : char}
                  </span>
                );
              })}
            </span>
          </Fragment>
        );
      })}
    </>
  );
};

/** A zero-size box on the baseline: its top is the line's baseline. */
const Base = ({ end }: { end?: boolean }) =>
  end ? <i data-end className="inline-block size-0" /> : <i data-base className="inline-block size-0" />;

type FilmProps = { illustration: Illustration; className?: string };

/**
 * The film is shown from `lg` (the column that holds it is hidden below). Smaller screens never mount it,
 * so they load no portrait and run no timeline.
 */
export const MaintenanceIllustration = (props: FilmProps) => (useMediaQuery(FILM_FROM) ? <Film {...props} /> : null);

const Film = ({ illustration, className }: FilmProps) => {
  const { reducedMotion } = useMotionTheme();
  const scope = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const layers = useRef<DotLayers>({ field: 0, fieldOut: 0, ht: 0, htOut: 0, htDim: 1 });
  const portraitDots = useRef<{ values: Float32Array; version: number } | null>(null);
  const [ready, setReady] = useState(false);
  const { checking } = useSharedLiveCheck();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const ids = { blur: `film-blur-${uid}`, paint: `film-paint-${uid}`, clip: `film-clip-${uid}` };

  const { steps, versionFrom, versionTo, opening, intro, kicker, closing, signature, portrait } = illustration;
  const countChars = Array.from(versionTo);
  const counterAt = lastIndexOf(countChars, COUNTER_GLYPH);
  const greeting = (intro.trim().split(/\s+/)[0] ?? "").replace(/[^\p{L}\p{N}'’]+$/u, "");
  const tittleAt = Array.from(greeting).indexOf("i");
  const labelOf = (scene: IllustrationScene) => steps.find((step) => step.scene === scene)?.label ?? "";
  const word = (labelOf("content").split(/\s+/).at(-1) ?? "").replace(/[^\p{L}\p{N}]/gu, "");
  const wordChars = Array.from(word);
  const wordMark: Mark | undefined =
    wordChars.indexOf("o") >= 0
      ? { at: wordChars.indexOf("o"), attr: "data-o", hidden: true }
      : wordChars.indexOf("i") >= 0
        ? { at: wordChars.indexOf("i"), attr: "data-tittle", char: "ı" }
        : undefined;

  /* Build only with the fonts in and the card on screen: the film measures its glyphs. */
  useEffect(() => {
    const root = scope.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;
    let fonts = false;
    let sized = false;
    let live = true;
    const update = () => live && setReady(fonts && sized);
    void document.fonts.ready.then(() => {
      fonts = true;
      update();
    });
    const observer = new ResizeObserver(([entry]) => {
      const width = entry?.contentRect.width ?? 0;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round((width * H * dpr) / W);
      sized = width > 0;
      update();
    });
    observer.observe(root);
    return () => {
      live = false;
      observer.disconnect();
    };
  }, []);

  /* The portrait, sampled once: how much ink falls on each halftone dot (the drawing comes back as ink dots). */
  useEffect(() => {
    portraitDots.current = null;
    if (!portrait) return;
    let live = true;
    const image = new Image();
    image.onload = () => {
      if (!live) return;
      const sample = document.createElement("canvas");
      sample.width = HT_COLS;
      sample.height = HT_ROWS;
      const context = sample.getContext("2d", { willReadFrequently: true });
      if (!context) return;
      const ratio = image.naturalWidth && image.naturalHeight ? image.naturalHeight / image.naturalWidth : 1;
      const width = HT.portrait.w / HT.gap;
      context.drawImage(image, HT.portrait.x / HT.gap, HT.portrait.y / HT.gap, width, width * ratio);
      const { data } = context.getImageData(0, 0, HT_COLS, HT_ROWS);
      const values = new Float32Array(HT_COLS * HT_ROWS);
      for (let index = 0; index < values.length; index += 1) {
        const [r = 0, g = 0, b = 0, a = 0] = data.subarray(index * 4, index * 4 + 4);
        const ink = (1 - (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255) * (a / 255);
        values[index] = Math.pow(clamp01((ink - 0.06) / 0.55), 0.8);
      }
      portraitDots.current = { values, version: (portraitDots.current?.version ?? 0) + 1 };
    };
    image.src = portrait;
    return () => {
      live = false;
    };
  }, [portrait]);

  /* The dot layers (upgrade field, halftone) are drawn on a canvas, only when they change. */
  useEffect(() => {
    const root = scope.current;
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!root || !canvas || !context) return;
    let last = "";
    const draw = () => {
      const d = layers.current;
      const field = d.field > 0 && d.fieldOut < 1;
      const halftone = d.ht > 0 && d.htOut < 1;
      const color = field || halftone ? getComputedStyle(root).color : "";
      const portraitState = portraitDots.current;
      const key = `${d.field}|${d.fieldOut}|${d.ht}|${d.htOut}|${d.htDim}|${color}|${canvas.width}|${portraitState?.version ?? 0}`;
      if (key === last) return;
      last = key;
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
      if (!field && !halftone) return;
      context.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
      context.fillStyle = color;

      if (field) {
        context.globalAlpha = 1;
        context.beginPath();
        for (let row = 0; row < FIELD_ROWS; row += 1) {
          const grow = easeOut(clamp01(d.field * 1.5 - (row / FIELD_ROWS) * 0.5));
          const radius = FIELD.r * grow * (1 - d.fieldOut);
          if (radius < 0.05) continue;
          const y = FIELD.y0 + row * FIELD.gap;
          for (let col = 0; col < FIELD_COLS; col += 1) {
            const x = FIELD.x0 + col * FIELD.gap;
            const { hole } = FIELD;
            if (x > hole.x0 && x < hole.x1 && y > hole.y0 && y < hole.y1) continue;
            context.moveTo(x + radius, y);
            context.arc(x, y, radius, 0, TAU);
          }
        }
        context.fill();
      }

      if (halftone) {
        const values = portraitState?.values;
        const background = new Path2D();
        const figure = new Path2D();
        for (let row = 0; row < HT_ROWS; row += 1) {
          const y = HT.gap / 2 + row * HT.gap;
          const sweep = easeOut(clamp01(d.ht * 1.6 - (y / H) * 0.6)) * (1 - d.htOut);
          if (sweep <= 0) continue;
          for (let col = 0; col < HT_COLS; col += 1) {
            const x = HT.gap / 2 + col * HT.gap;
            const value = values?.[row * HT_COLS + col] ?? 0;
            const radius = value > 0.05 ? HT.rMax * value * sweep : HT.rBg * sweep;
            const path = value > 0.05 ? figure : background;
            path.moveTo(x + radius, y);
            path.arc(x, y, radius, 0, TAU);
          }
        }
        context.globalAlpha = 0.28;
        context.fill(background);
        context.globalAlpha = d.htDim;
        context.fill(figure);
        context.globalAlpha = 1;
      }
    };
    gsap.ticker.add(draw);
    return () => gsap.ticker.remove(draw);
  }, []);

  useGSAP(
    () => {
      const root = scope.current;
      if (!root || !ready) return;
      const q = gsap.utils.selector(root);
      const one = (selector: string) => root.querySelector<HTMLElement>(selector);

      /* ---- Measure the glyphs the dot lands on, before any tween moves them. ---- */
      const box = root.getBoundingClientRect();
      const k = W / box.width;
      const toX = (px: number) => (px - box.left) * k;
      const toY = (px: number) => (px - box.top) * k;
      const pen = document.createElement("canvas").getContext("2d");
      const emOf = (el: Element) => parseFloat(getComputedStyle(el).fontSize) * k;
      const baselineOf = (el: Element) => {
        const base = el.closest("[data-line]")?.querySelector("[data-base]");
        return base ? toY(base.getBoundingClientRect().top) : 0;
      };
      /** A glyph's ink box, in film units. */
      const inkOf = (el: HTMLElement, char: string) => {
        const style = getComputedStyle(el);
        if (pen) pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        const m = pen?.measureText(char);
        const left = toX(el.getBoundingClientRect().left);
        const base = baselineOf(el);
        const ascent = (m?.actualBoundingBoxAscent ?? 0) * k;
        return {
          x0: left - (m?.actualBoundingBoxLeft ?? 0) * k,
          x1: left + (m?.actualBoundingBoxRight ?? 0) * k,
          y0: base - ascent,
          y1: base + (m?.actualBoundingBoxDescent ?? 0) * k,
          tittleTop: base - (pen?.measureText("i").actualBoundingBoxAscent ?? 0) * k,
        };
      };
      /** The dot as the full stop after a line (its [data-end] marker). */
      const periodAt = (marker: HTMLElement | null): Point => {
        if (!marker?.parentElement) return { x: W / 2, y: H / 2, r: DOT_R };
        const rect = marker.getBoundingClientRect();
        const r = emOf(marker.parentElement) * 0.12;
        return { x: toX(rect.left) + r * 1.5, y: toY(rect.top) - r, r };
      };
      /** The dot as an i's tittle (the glyph is a dotless ı). */
      const tittleAt = (el: HTMLElement | null, fallback: HTMLElement | null): Point => {
        if (!el) return periodAt(fallback);
        const glyph = inkOf(el, "ı");
        const stem = glyph.x1 - glyph.x0;
        const r = stem * 0.6;
        // Bottom where the real tittle ends, so the gap above the stem stays.
        return { x: (glyph.x0 + glyph.x1) / 2, y: glyph.tittleTop + stem - r, r };
      };
      const counterEl = one('[data-scene="opening"] [data-counter]');
      const counterInk = counterEl ? inkOf(counterEl, countChars[counterAt] ?? "0") : null;
      const counter = counterInk
        ? {
            x: (counterInk.x0 + counterInk.x1) / 2,
            y: (counterInk.y0 + counterInk.y1) / 2,
            rx: (counterInk.x1 - counterInk.x0) * 0.3,
            ry: (counterInk.y1 - counterInk.y0) * 0.37,
          }
        : null;
      const countEnd = periodAt(one('[data-scene="opening"] [data-count] [data-end]'));
      const tittle = tittleAt(one("[data-hi] [data-tittle]"), one("[data-hi] [data-end]"));
      const introStop = periodAt(one("[data-intro] [data-end]"));
      const oEl = one("[data-wordmark] [data-o]");
      const oInk = oEl ? inkOf(oEl, "o") : null;
      const wordSpot: Point = oInk
        ? { x: (oInk.x0 + oInk.x1) / 2, y: (oInk.y0 + oInk.y1) / 2, r: (oInk.x1 - oInk.x0) / 2 }
        : tittleAt(one("[data-wordmark] [data-tittle]"), one("[data-wordmark] [data-end]"));
      const leadStop = periodAt(one("[data-lead] [data-end]"));
      const nameStop = periodAt(one("[data-name] [data-end]"));

      if (counter) {
        gsap.set(q("[data-paint-clip]"), { attr: { cx: counter.x, cy: counter.y, rx: counter.rx, ry: counter.ry } });
      }
      const ringR = wordSpot.r * 2.3;
      gsap.set(q("[data-o-ring]"), { attr: { cx: wordSpot.x, cy: wordSpot.y, r: ringR } });
      gsap.set(q("[data-o-guide='h']"), { attr: { x1: 0, x2: W, y1: wordSpot.y, y2: wordSpot.y } });
      gsap.set(q("[data-o-guide='v']"), {
        attr: { x1: wordSpot.x, x2: wordSpot.x, y1: wordSpot.y - ringR - 30, y2: wordSpot.y + ringR + 30 },
      });

      /* ---- The timeline. ---- */
      const tl = gsap.timeline({ repeat: -1, defaults: { ease: "power3.out", duration: 0.6 } });
      const dot = q("[data-dot]");
      const dotScale = q("[data-dot-scale]");
      const blur = q("[data-dot-blur]");
      const paint = q("[data-paint]");
      const d = layers.current;

      const show = (selector: string, at: number) => tl.set(q(selector), { autoAlpha: 1 }, at);
      const hide = (selector: string, at: number) => tl.set(q(selector), { autoAlpha: 0 }, at);
      const lettersIn = (selector: string, at: number, from: gsap.TweenVars, stagger = 0.04, duration = 0.7) =>
        tl.fromTo(
          q(selector),
          { autoAlpha: 0, filter: "blur(8px)", transformOrigin: "0% 100%", ...from },
          {
            autoAlpha: 1,
            filter: "blur(0px)",
            xPercent: 0,
            yPercent: 0,
            rotate: 0,
            skewX: 0,
            duration,
            stagger,
            ease: "expo.out",
          },
          at,
        );
      const lettersOut = (selector: string, at: number) =>
        tl.to(
          q(selector),
          { yPercent: -50, autoAlpha: 0, filter: "blur(8px)", duration: 0.4, stagger: 0.012, ease: "power2.in" },
          at,
        );
      const fadeIn = (selector: string, at: number) =>
        tl.fromTo(
          q(selector),
          { autoAlpha: 0, y: 8, filter: "blur(4px)" },
          { autoAlpha: 1, y: 0, filter: "blur(0px)", duration: 0.6, stagger: 0.1 },
          at,
        );
      const fadeOut = (selector: string, at: number) =>
        tl.to(q(selector), { autoAlpha: 0, duration: 0.35, ease: "power2.in" }, at);
      const draw = (selector: string, at: number, duration = 0.8) =>
        tl.fromTo(
          q(selector),
          { strokeDasharray: 1, strokeDashoffset: 1 },
          { strokeDashoffset: 0, duration, ease: "power2.inOut", stagger: 0.12 },
          at,
        );

      /** Where the dot is (in film units) as the timeline is built, in time order. */
      let spot = { x: counter?.x ?? W / 2, y: -30, s: 1 };
      /** Moves the dot, with a motion blur along the way it travels. */
      const dotTo = (
        to: { x: number; y: number },
        at: number,
        options: { duration?: number; scale?: number; ease?: string } = {},
      ) => {
        const duration = options.duration ?? 0.6;
        const ease = options.ease ?? "power3.inOut";
        const dx = to.x - spot.x;
        const dy = to.y - spot.y;
        const distance = Math.hypot(dx, dy);
        tl.to(dot, { x: to.x, y: to.y, duration, ease }, at);
        if (options.scale !== undefined) tl.to(dotScale, { scale: options.scale, duration, ease }, at);
        if (distance > 24) {
          const amount = Math.min(7, distance / 28);
          const deviation = `${((Math.abs(dx) / distance) * amount).toFixed(2)} ${((Math.abs(dy) / distance) * amount).toFixed(2)}`;
          tl.to(blur, { attr: { stdDeviation: deviation }, duration: duration * 0.45, ease: "power1.in" }, at).to(
            blur,
            { attr: { stdDeviation: "0 0" }, duration: duration * 0.55, ease: "power1.out" },
            at + duration * 0.45,
          );
        }
        spot = { x: to.x, y: to.y, s: options.scale ?? spot.s };
      };
      const scaleFor = (point: Point) => point.r / DOT_R;
      /** The dot presses: it squeezes and sends out a ring. */
      const tap = (at: number) =>
        tl
          .to(q("[data-dot-core]"), { scale: 0.7, duration: 0.12, ease: "power2.in", transformOrigin: "50% 50%" }, at)
          .to(q("[data-dot-core]"), { scale: 1, duration: 0.3, ease: "back.out(3)" }, at + 0.12)
          .fromTo(
            q("[data-dot-ring]"),
            { scale: 0.6, autoAlpha: 0.8, transformOrigin: "50% 50%" },
            { scale: 2.8, autoAlpha: 0, duration: 0.6, ease: "power2.out" },
            at + 0.05,
          );
      /* Every loop starts with everything hidden. */
      tl.set(q("[data-scene], [data-title], [data-art]"), { autoAlpha: 0 }, 0)
        .set(d, { field: 0, fieldOut: 0, ht: 0, htOut: 0, htDim: 1 }, 0)
        .set(paint, { attr: { r: 0 } }, 0)
        .set(blur, { attr: { stdDeviation: "0 0" } }, 0)
        .set(dot, { x: spot.x, y: spot.y }, 0)
        .set(dotScale, { scale: 1, transformOrigin: "50% 50%" }, 0);

      /* Opening: the new version; the dot drops into its counter and paints it. */
      let t = 0.3;
      show('[data-scene="opening"]', t);
      lettersIn("[data-count] [data-letter]", t, { yPercent: 45, filter: "blur(14px)" }, 0.07, 0.9);
      lettersIn("[data-opening-line] [data-letter]", t + 0.55, { yPercent: 60 }, 0.018);
      if (counter) {
        dotTo({ x: counter.x, y: counter.y }, t + 0.9, { duration: 0.8, ease: "bounce.out" });
        tl.set(paint, { attr: { cx: counter.x, cy: counter.y + counter.ry * 0.4 } }, t + 1.6)
          .to(
            paint,
            {
              attr: { r: Math.hypot(counter.rx, counter.ry) * 1.15, cy: counter.y },
              duration: 1.1,
              ease: "power2.out",
            },
            t + 1.65,
          )
          .to(dotScale, { scale: 0, duration: 0.35, ease: "power2.in" }, t + 1.65);
        spot = { ...spot, s: 0 };
        tl.to(paint, { attr: { r: 0 }, duration: 0.45, ease: "power2.in" }, t + 3.05);
      } else {
        dotTo(countEnd, t + 0.9, { duration: 0.8, ease: "bounce.out", scale: scaleFor(countEnd) });
      }
      lettersOut("[data-count] [data-letter], [data-opening-line] [data-letter]", t + 3.0);
      hide('[data-scene="opening"]', t + 3.6);
      t += 3.4;

      /* Intro: the first word, the dot as its tittle; then the whole line, the dot as its full stop. */
      show('[data-scene="intro"]', t);
      lettersIn("[data-hi] [data-letter]", t, { yPercent: 35, filter: "blur(14px)" }, 0.08, 0.9);
      dotTo(tittle, t + 0.25, { duration: 0.85, scale: scaleFor(tittle) });
      tl.to(
        q("[data-hi] [data-letter]"),
        { xPercent: -40, autoAlpha: 0, filter: "blur(10px)", duration: 0.35, stagger: 0.03, ease: "power2.in" },
        t + 1.8,
      );
      lettersIn(
        "[data-intro] [data-letter]",
        t + 2.0,
        { xPercent: 70, filter: "blur(10px)", transformOrigin: "50% 50%" },
        0.022,
        0.55,
      );
      dotTo(introStop, t + 2.05, { duration: 0.9, scale: scaleFor(introStop) });
      lettersOut("[data-intro] [data-letter]", t + 4.3);
      hide('[data-scene="intro"]', t + 4.8);
      t += 4.7;

      /* The steps. */
      const scenes: Record<IllustrationScene, (s: number) => void> = {
        manage: (s) => {
          tl.fromTo(
            q("[data-card]"),
            { autoAlpha: 0, y: 30, scale: 0.96, transformOrigin: "50% 50%" },
            { autoAlpha: 1, y: 0, scale: 1, duration: 0.8, ease: "expo.out" },
            s,
          );
          dotTo(placed(CARD.toggle.x, CARD.toggle.y, MANAGE_AT), s + 0.45, { scale: 1 });
          tap(s + 1.05);
          tl.fromTo(q("[data-knob]"), { x: 0 }, { x: 14, duration: 0.35, ease: "power2.out" }, s + 1.1).fromTo(
            q("[data-track-on]"),
            { autoAlpha: 0 },
            { autoAlpha: 1, duration: 0.3 },
            s + 1.1,
          );
          dotTo(placed(CARD.slider.from, CARD.slider.y, MANAGE_AT), s + 1.35, { duration: 0.5 });
          const drag = CARD.slider.to - CARD.slider.from;
          tl.fromTo(
            q("[data-slider-knob]"),
            { x: 0 },
            { x: drag, duration: 0.75, ease: "power2.inOut" },
            s + 1.9,
          ).fromTo(
            q("[data-slider-fill]"),
            { attr: { x2: CARD.slider.from } },
            { attr: { x2: CARD.slider.to }, duration: 0.75, ease: "power2.inOut" },
            s + 1.9,
          );
          dotTo(placed(CARD.slider.to, CARD.slider.y, MANAGE_AT), s + 1.9, { duration: 0.75, ease: "power2.inOut" });
          draw("[data-chart]", s + 2.0, 1.1);
          tl.fromTo(
            q("[data-chart-end]"),
            { scale: 0, transformOrigin: "50% 50%" },
            { scale: 1, duration: 0.4, ease: "back.out(3)" },
            s + 3.0,
          );
          dotTo(placed(CARD.button.x, CARD.button.y, MANAGE_AT), s + 2.75, { duration: 0.5 });
          tap(s + 3.3);
          tl.fromTo(
            q("[data-button]"),
            { scale: 1, transformOrigin: "50% 50%" },
            { scale: 0.95, duration: 0.12, yoyo: true, repeat: 1, ease: "power2.inOut" },
            s + 3.3,
          );
        },
        construct: (s) => {
          tl.fromTo(
            q("[data-corner]"),
            { y: -60, scaleY: 1.9, autoAlpha: 0, transformOrigin: "50% 50%" },
            { y: 0, scaleY: 1, autoAlpha: 1, duration: 0.65, stagger: 0.07, ease: "power3.out" },
            s,
          );
          const [x, y] = CORNERS[RED_CORNER];
          dotTo(placed(x, y, CONSTRUCT_AT), s + 0.3, { scale: 1, duration: 0.7 });
          draw("[data-frame]", s + 0.95, 0.8);
          tl.fromTo(
            q("[data-block]"),
            { y: -30, autoAlpha: 0 },
            { y: 0, autoAlpha: 1, duration: 0.55, stagger: 0.15, ease: "back.out(1.7)" },
            s + 1.6,
          );
          tap(s + 2.5);
        },
        content: (s) => {
          lettersIn(
            "[data-wordmark] [data-letter]",
            s,
            { xPercent: 60, filter: "blur(10px)", transformOrigin: "50% 50%" },
            0.05,
          );
          dotTo(wordSpot, s + 0.25, { scale: scaleFor(wordSpot), duration: 0.8 });
          draw("[data-o-ring]", s + 0.95, 0.9);
          draw("[data-o-guide]", s + 1.05, 0.8);
        },
        redesign: (s) => {
          draw("[data-mark-guide]", s - 0.1, 0.8);
          dotTo(MARK.top, s + 0.2, { scale: MARK.r / DOT_R, duration: 0.7 });
          draw("[data-mark]", s + 0.35, 1.0);
          tl.fromTo(
            q("[data-twin]"),
            { scale: 0, transformOrigin: "50% 50%" },
            { scale: 1, duration: 0.5, ease: "back.out(2.5)" },
            s + 0.95,
          ).fromTo(
            q("[data-mark]"),
            { attr: { "stroke-width": 30 } },
            { attr: { "stroke-width": 20 }, duration: 0.7, ease: "power2.inOut" },
            s + 2.0,
          );
          fadeIn('[data-art="redesign"] [data-footer] > *', s + 1.0);
        },
        upgrade: (s) => {
          tl.fromTo(d, { field: 0 }, { field: 1, duration: 1.3, ease: "power1.inOut" }, s - 0.2);
          dotTo(FIELD_SPOT, s + 0.3, { scale: 0.48, duration: 0.7 });
          fadeIn('[data-art="upgrade"] [data-box] > *', s + 0.4);
          const count = one("[data-count-value]");
          const from = versionFrom.match(/^(\D*)(\d+(?:\.\d+)?)(.*)$/);
          const to = versionTo.match(/^(\D*)(\d+(?:\.\d+)?)(.*)$/);
          if (count && from && to && from[1] === to[1]) {
            const decimals = Math.max(from[2]?.split(".")[1]?.length ?? 0, to[2]?.split(".")[1]?.length ?? 0);
            const value = { v: Number(from[2]) };
            tl.fromTo(
              value,
              { v: Number(from[2]) },
              {
                v: Number(to[2]),
                duration: 1.5,
                ease: "power2.inOut",
                onUpdate: () => {
                  count.textContent = `${to[1] ?? ""}${value.v.toFixed(decimals)}${to[3] ?? ""}`;
                },
              },
              s + 0.9,
            );
          } else if (count) {
            tl.set(count, { textContent: versionFrom }, s).set(count, { textContent: versionTo }, s + 1.6);
          }
          tap(s + 2.5);
        },
      };

      steps.forEach((step, index) => {
        const title = `[data-title="${index}"]`;
        // The upgrade field fills the frame, like the reference's dot grid: its box carries the label instead.
        const titled = step.scene !== "upgrade";
        if (titled) {
          show(title, t);
          fadeIn(`${title} [data-kicker]`, t);
          lettersIn(`${title} [data-word] [data-letter]`, t + 0.1, { yPercent: 80, rotate: 16 }, 0.045);
          fadeIn(`${title} [data-sub]`, t + 0.45);
        }
        const s = t + 0.35;
        tl.fromTo(q(`[data-art="${step.scene}"]`), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 }, s - 0.1);
        scenes[step.scene](s);
        const end = t + STEP_SECONDS[step.scene] - 0.5;
        fadeOut(`[data-art="${step.scene}"]`, end);
        if (titled) {
          lettersOut(`${title} [data-word] [data-letter]`, end);
          fadeOut(`${title} [data-kicker], ${title} [data-sub]`, end);
          hide(title, end + 0.5);
        } else {
          tl.to(d, { fieldOut: 1, duration: 0.8, ease: "power2.in" }, end);
        }
        t += STEP_SECONDS[step.scene];
      });

      /* Finale: the halftone portrait; the dot is the first line's full stop. */
      show('[data-scene="finale"]', t);
      tl.fromTo(d, { ht: 0 }, { ht: 1, duration: 1.9, ease: "power1.inOut" }, t);
      lettersIn("[data-lead] [data-letter]", t + 0.9, { xPercent: 50, filter: "blur(8px)" }, 0.02, 0.6);
      dotTo(leadStop, t + 1.0, { scale: scaleFor(leadStop), duration: 0.9 });
      lettersIn("[data-closing-line] [data-letter]", t + 1.4, { xPercent: 50, filter: "blur(8px)" }, 0.02, 0.6);
      const still = t + 3.4;
      lettersOut("[data-lead] [data-letter], [data-closing-line] [data-letter]", t + 4.3);
      tl.to(d, { htDim: 0.4, duration: 0.6 }, t + 4.3);
      hide('[data-scene="finale"]', t + 4.8);
      t += 4.7;

      /* Signature: the name sweeps in, then the tags. */
      show('[data-scene="signature"]', t);
      lettersIn("[data-name] [data-letter]", t, { xPercent: 90, skewX: -30, filter: "blur(10px)" }, 0.025, 0.7);
      dotTo(nameStop, t + 0.15, { scale: scaleFor(nameStop), duration: 0.8 });
      fadeIn("[data-tag]", t + 0.6);
      lettersOut("[data-name] [data-letter]", t + 3.4);
      fadeOut("[data-tag]", t + 3.4);
      tl.to(d, { htOut: 1, duration: 0.8, ease: "power2.in" }, t + 3.4);
      hide('[data-scene="signature"]', t + 3.9);
      t += 4.0;

      /* The dot drops away; the loop starts again. */
      dotTo({ x: spot.x, y: H + 40 }, t + 0.2, { duration: 0.6, ease: "power3.in" });
      tl.set({}, {}, t + 1.1);

      if (reducedMotion) tl.pause(still);
      // Development only: window.__film.seek(t) / .play() / .duration(), like the splash's __splash.
      if (process.env.NODE_ENV !== "production") {
        (window as Window & { __film?: gsap.core.Timeline }).__film = tl;
      }
    },
    { scope, dependencies: [ready, reducedMotion, illustration] },
  );

  // A status check: the dot rings once.
  useGSAP(
    () => {
      if (!checking || !scope.current) return;
      gsap.fromTo(
        gsap.utils.selector(scope.current)("[data-dot-ring]"),
        { scale: 0.6, autoAlpha: 0.8, transformOrigin: "50% 50%" },
        { scale: 3, autoAlpha: 0, duration: 0.8, ease: "power2.out" },
      );
    },
    { dependencies: [checking] },
  );

  const fg = "fill-[var(--film-fg)]";
  const stroke = "stroke-[var(--film-fg)]";

  return (
    <div
      ref={scope}
      aria-hidden
      style={{ "--film-fg": "var(--text-primary)" } as CSSProperties}
      className={cn(
        "@container relative aspect-[4/5] h-full max-h-full overflow-hidden rounded-[1.75rem] border border-ink/10 bg-transparent font-grotesk text-[var(--film-fg)]",
        className,
      )}
    >
      {/* Back: the counter's paint. */}
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 size-full">
        <defs>
          <filter id={ids.paint} x="-30%" y="-30%" width="160%" height="160%">
            <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="9" xChannelSelector="R" yChannelSelector="G" />
          </filter>
          <clipPath id={ids.clip}>
            <ellipse data-paint-clip cx={0} cy={0} rx={0} ry={0} />
          </clipPath>
        </defs>
        <g clipPath={`url(#${ids.clip})`}>
          <circle data-paint cx={0} cy={0} r={0} fill="var(--signal)" filter={`url(#${ids.paint})`} />
        </g>
      </svg>

      {/* The dot layers: the upgrade field and the halftone portrait. */}
      <canvas ref={canvasRef} className="absolute inset-0 size-full" />

      {/* Artwork. */}
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 size-full">
        {/* Manage: a settings card. */}
        <g data-art="manage" className="invisible">
          <g transform={`translate(${MANAGE_AT.x} ${MANAGE_AT.y})`}>
            <g data-card>
              <rect
                x={70}
                y={228}
                width={220}
                height={298}
                rx={24}
                className={cn(fg, stroke)}
                fillOpacity={0.07}
                strokeOpacity={0.14}
              />
              <rect x={92} y={257} width={74} height={9} rx={4.5} className={fg} fillOpacity={0.85} />
              <rect x={240} y={251} width={36} height={22} rx={11} className={fg} fillOpacity={0.22} />
              <rect data-track-on x={240} y={251} width={36} height={22} rx={11} fill="var(--signal)" opacity={0} />
              <circle data-knob cx={251} cy={262} r={8} className={fg} />
              <line x1={92} y1={290} x2={268} y2={290} className={stroke} strokeOpacity={0.1} />
              <rect x={92} y={305} width={52} height={8} rx={4} className={fg} fillOpacity={0.85} />
              <rect x={252} y={305} width={16} height={8} rx={4} className={fg} fillOpacity={0.4} />
              <line
                x1={92}
                y1={330}
                x2={268}
                y2={330}
                className={stroke}
                strokeOpacity={0.18}
                strokeWidth={4}
                strokeLinecap="round"
              />
              <line
                data-slider-fill
                x1={92}
                y1={330}
                x2={150}
                y2={330}
                className={stroke}
                strokeWidth={4}
                strokeLinecap="round"
              />
              <circle data-slider-knob cx={150} cy={330} r={8} className={fg} />
              <rect x={92} y={358} width={84} height={7} rx={3.5} className={fg} fillOpacity={0.35} />
              <text x={90} y={402} className={cn(fg, "font-grotesk text-[34px] font-bold")} letterSpacing={-1}>
                {versionTo}
              </text>
              {[422, 444, 466].map((y) => (
                <line key={y} x1={92} y1={y} x2={268} y2={y} className={stroke} strokeOpacity={0.08} />
              ))}
              <path
                data-chart
                d="M92 462 C120 461 138 458 160 452 S198 441 220 436 S250 424 268 410"
                pathLength={1}
                className={cn(stroke, "fill-none")}
                strokeWidth={2.5}
                strokeLinecap="round"
              />
              <circle data-chart-end cx={268} cy={410} r={4.5} className={fg} />
              <rect data-button x={92} y={478} width={176} height={32} rx={16} className={fg} />
            </g>
          </g>
        </g>

        {/* Construct: eight dots, then frames and blocks between them. */}
        <g data-art="construct" className="invisible" transform={`translate(${CONSTRUCT_AT.x} ${CONSTRUCT_AT.y})`}>
          {[
            [98, 250, 164, 54],
            [98, 304, 164, 144],
            [98, 448, 164, 54],
          ].map(([x, y, width, height]) => (
            <rect
              key={`${x}-${y}`}
              data-frame
              x={x}
              y={y}
              width={width}
              height={height}
              pathLength={1}
              className={cn(stroke, "fill-none")}
              strokeOpacity={0.4}
            />
          ))}
          {[
            [112, 318, 62, 52],
            [186, 318, 62, 52],
            [112, 382, 136, 52],
          ].map(([x, y, width, height]) => (
            <rect
              key={`${x}-${y}`}
              data-block
              x={x}
              y={y}
              width={width}
              height={height}
              rx={6}
              className={cn(fg, stroke)}
              fillOpacity={0.12}
              strokeOpacity={0.5}
            />
          ))}
          {CORNERS.map(([x, y], index) =>
            index === RED_CORNER ? null : <circle key={index} data-corner cx={x} cy={y} r={DOT_R} className={fg} />,
          )}
        </g>

        {/* Content: guides around the dot-as-letter. */}
        <g data-art="content" className="invisible">
          <line data-o-guide="h" pathLength={1} stroke="var(--signal)" strokeOpacity={0.3} />
          <line data-o-guide="v" pathLength={1} stroke="var(--signal)" strokeOpacity={0.3} />
          <circle data-o-ring pathLength={1} className="fill-none" stroke="var(--signal)" strokeOpacity={0.55} />
        </g>

        {/* Redesign: a mark on crosshair guides. */}
        <g data-art="redesign" className="invisible">
          <line
            data-mark-guide
            x1={MARK.top.x}
            y1={150}
            x2={MARK.top.x}
            y2={440}
            pathLength={1}
            stroke="var(--signal)"
            strokeOpacity={0.45}
          />
          <line
            data-mark-guide
            x1={0}
            y1={MARK.top.y}
            x2={W}
            y2={MARK.top.y}
            pathLength={1}
            stroke="var(--signal)"
            strokeOpacity={0.45}
          />
          <path
            data-mark
            d="M144 362 V218 L200 318 L256 218 V362"
            pathLength={1}
            className={cn(stroke, "fill-none")}
            strokeWidth={30}
            strokeLinejoin="miter"
            strokeMiterlimit={3}
          />
          <circle data-twin cx={MARK.twin.x} cy={MARK.twin.y} r={MARK.r} fill="var(--signal)" />
        </g>
      </svg>

      {/* Words. */}
      <div data-scene="opening" className="invisible absolute inset-x-0 top-[30%] px-[10%]">
        <p
          data-line
          data-count
          className="text-[length:32cqw] leading-[0.9] font-bold tracking-[-0.06em] whitespace-nowrap"
        >
          <Base />
          <Letters text={versionTo} mark={counterAt >= 0 ? { at: counterAt, attr: "data-counter" } : undefined} />
          <Base end />
        </p>
        <p data-opening-line className="mt-[2.5cqw] text-[length:7.5cqw] leading-none font-semibold tracking-[-0.03em]">
          <Letters text={opening} />
        </p>
      </div>

      <div data-scene="intro" className="invisible absolute inset-x-0 top-[22%] px-[10%]">
        <p
          data-line
          data-hi
          className="absolute text-[length:34cqw] leading-none font-bold tracking-[-0.05em] whitespace-nowrap"
        >
          <Base />
          <Letters
            text={greeting}
            mark={tittleAt >= 0 ? { at: tittleAt, attr: "data-tittle", char: "ı" } : undefined}
          />
          <Base end />
        </p>
        <p data-intro className="text-[length:11cqw] leading-[1.02] font-bold tracking-[-0.045em]">
          <Letters text={intro} />
          <Base end />
        </p>
      </div>

      {steps.map((step, index) => {
        const { verb, rest } = splitLabel(step.label);
        return (
          <div key={index} data-title={index} className="invisible absolute inset-x-0 top-[9%] px-[10%]">
            <p data-kicker className="text-[length:3.8cqw] leading-none font-semibold opacity-55">
              {kicker}
            </p>
            <p
              data-word
              className="mt-[1cqw] text-[length:11.5cqw] leading-[1.05] font-bold tracking-[-0.045em] whitespace-nowrap"
            >
              <Letters text={verb} />
            </p>
            <p data-sub className="text-[length:4cqw] leading-tight font-light opacity-60">
              {rest}
            </p>
          </div>
        );
      })}

      <div data-art="content" className="invisible absolute inset-x-0 top-[50%] flex justify-center">
        <p
          data-line
          data-wordmark
          className="text-[length:16cqw] leading-none font-bold tracking-[-0.04em] whitespace-nowrap"
        >
          <Base />
          <Letters text={word} mark={wordMark} />
          <Base end />
        </p>
      </div>

      <div data-art="redesign" className="invisible absolute inset-x-0 top-[84%] px-[10%]">
        <p data-footer className="flex items-baseline gap-[3cqw]">
          <span className="text-[length:6.5cqw] leading-none font-bold tracking-[-0.03em]">{versionTo}</span>
          <span className="text-[length:4cqw] leading-none font-light line-through opacity-60">{versionFrom}</span>
        </p>
      </div>

      <div
        data-art="upgrade"
        className="invisible absolute inset-x-0 top-[36%] flex h-[30%] items-center justify-center"
      >
        <div data-box className="flex flex-col items-center gap-[2cqw]">
          <p data-count-value className="text-[length:16cqw] leading-none font-bold tracking-[-0.04em] tabular-nums">
            {versionFrom}
          </p>
          <p className="text-[length:4.8cqw] leading-none font-semibold">{labelOf("upgrade")}</p>
        </div>
      </div>

      <div
        data-scene="finale"
        className="invisible absolute inset-x-0 top-[68%] px-[10%] text-[length:5.6cqw] leading-[1.25] font-semibold tracking-[-0.02em]"
      >
        <p data-line data-lead className="opacity-55">
          <Base />
          <Letters text={closing.lead} />
          <Base end />
        </p>
        <p data-closing-line>
          <Letters text={closing.line} />
        </p>
      </div>

      <div data-scene="signature" className="invisible absolute inset-x-0 top-[64%] px-[10%]">
        <p data-line data-name className="text-[length:8.5cqw] leading-[1.05] font-bold tracking-[-0.04em]">
          <Base />
          <Letters text={signature.name} />
          <Base end />
        </p>
        <p className="mt-[3cqw] flex flex-wrap items-center gap-x-[2.4cqw] text-[length:3.6cqw] font-light">
          {signature.tags.map((tag, index) => (
            <Fragment key={index}>
              {index > 0 ? (
                <span data-tag className="opacity-50">
                  •
                </span>
              ) : null}
              <span data-tag>{tag}</span>
            </Fragment>
          ))}
        </p>
      </div>

      {/* Front: the dot, the protagonist, with its motion blur and the ring it sends out. */}
      <svg viewBox={`0 0 ${W} ${H}`} className="pointer-events-none absolute inset-0 size-full">
        <defs>
          <filter id={ids.blur} x="-300%" y="-300%" width="700%" height="700%">
            <feGaussianBlur data-dot-blur stdDeviation="0 0" />
          </filter>
        </defs>
        <g data-dot filter={`url(#${ids.blur})`}>
          <g data-dot-scale>
            <circle
              data-dot-ring
              r={DOT_R}
              className="fill-none"
              stroke="var(--signal)"
              strokeWidth={1.5}
              opacity={0}
            />
            <circle data-dot-core r={DOT_R} fill="var(--signal)" />
          </g>
        </g>
      </svg>
    </div>
  );
};
