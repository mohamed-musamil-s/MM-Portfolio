"use client";

import { animate, motion, useMotionValue, useScroll, useTransform, type MotionValue } from "motion/react";
import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Marquee } from "@/components/motion/Marquee";
import { StatusDot } from "@/components/motion/StatusDot";
import { VelocitySkew } from "@/components/motion/VelocitySkew";
import { useIntroReady } from "@/components/splash/splash-state";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { usePointerParallax } from "@/hooks/usePointerParallax";
import { useMotionTheme } from "@/hooks/useMotionTheme";
import { cn } from "@/lib/shared/cn";
import type { HomeContent } from "@/lib/shared/content/home-schema";
import { EASE_PRINT } from "@/lib/motion/tokens";
import { Pill } from "./section-kit";

/*
 * The home hero (docs/screens/HOME_BUSINESS.md §5), after the previous
 * portfolio: the name massive in the wide face (second line in outline), the
 * role, the intro and two pill buttons on the left; the ink portrait bleeding
 * off the right edge; a stats rail along the bottom. Entrances wait for the
 * splash.
 *
 * Large screens: parallax. The hero stays pinned for one screen of scroll
 * while its layers move at different speeds, as if at different depths: the
 * grid barely moves, the portrait rises and grows a little, the name lines
 * drift apart sideways as they rise, and the status, the intro and the stats
 * move fastest and fade, while the stage settles back a touch. The marquee
 * band and About rise over it on paper. Phones and reduced motion: one plain
 * hero.
 */

type HeroContent = HomeContent["hero"];

const rise = (ready: boolean, delay: number, distance = 28) => ({
  initial: { opacity: 0, y: distance },
  animate: ready ? { opacity: 1, y: 0 } : { opacity: 0, y: distance },
  transition: { delay, duration: 0.9, ease: EASE_PRINT },
});

/** Scroll (in svh) the stage stays pinned while its layers move; About rises over it meanwhile. */
const PARALLAX_TRAVEL_SVH = 100;

/**
 * The layers' moves over the pinned scroll (0 → 1), from the deepest to the nearest: the further
 * forward a layer sits, the further and faster it travels. Nearer layers fade as they leave.
 */
const useParallax = (progress: MotionValue<number>) => ({
  grid: { y: useTransform(progress, [0, 1], ["0svh", "-5svh"]) },
  portrait: {
    y: useTransform(progress, [0, 1], ["0svh", "-16svh"]),
    scale: useTransform(progress, [0, 1], [1, 1.1]),
  },
  name: { y: useTransform(progress, [0, 1], ["0svh", "-20svh"]) },
  lines: [
    useTransform(progress, [0, 1], ["0vw", "-7vw"]),
    useTransform(progress, [0, 1], ["0vw", "7vw"]),
    useTransform(progress, [0, 1], ["0vw", "-3.5vw"]),
  ],
  status: {
    y: useTransform(progress, [0, 0.6], ["0svh", "-30svh"]),
    opacity: useTransform(progress, [0, 0.25], [1, 0]),
  },
  details: {
    y: useTransform(progress, [0, 0.7], ["0svh", "-34svh"]),
    opacity: useTransform(progress, [0.05, 0.4], [1, 0]),
  },
  stats: {
    y: useTransform(progress, [0, 0.8], ["0svh", "-42svh"]),
    opacity: useTransform(progress, [0.1, 0.5], [1, 0]),
  },
  stage: { scale: useTransform(progress, [0.35, 1], [1, 0.94]) },
});

type Layers = ReturnType<typeof useParallax>;

/* ---------- Pieces ---------- */

/** Counts the number in a stat up from zero on entrance; prefix and suffix are marked in the accent. */
const StatValue = ({ value, ready, delay }: { value: string; ready: boolean; delay: number }) => {
  const match = /^([^\d]*)([\d.,]+)(.*)$/.exec(value);
  const prefix = match?.[1] ?? "";
  const target = match ? Number.parseFloat(match[2].replace(/,/g, "")) : 0;
  const suffix = match?.[3] ?? "";
  const count = useMotionValue(0);
  const [shown, setShown] = useState("0");

  useEffect(() => {
    if (!ready) {
      return;
    }
    const controls = animate(count, target, {
      delay,
      duration: 1.4,
      ease: EASE_PRINT,
      onUpdate: (latest) => setShown(Math.round(latest).toString()),
    });
    return () => controls.stop();
  }, [ready, target, delay, count]);

  if (!match) {
    return <>{value}</>;
  }
  return (
    <>
      <span className="text-signal">{prefix}</span>
      {shown}
      <span className="text-signal">{suffix}</span>
    </>
  );
};

const Name = ({
  lines,
  drift,
  ready,
}: {
  lines: readonly string[];
  drift: readonly (MotionValue<string> | undefined)[];
  ready: boolean;
}) => (
  <h1
    aria-label={lines.join(" ")}
    className="font-wide text-[clamp(2.6rem,min(7vw,14svh),8.4rem)] leading-[0.95] font-semibold tracking-[-0.02em] uppercase"
  >
    {lines.map((line, index) => (
      <motion.span key={`${line}-${index}`} aria-hidden style={{ x: drift[index] }} className="block">
        <span className="block overflow-hidden pb-[0.04em]">
          <motion.span
            className={cn(
              "block",
              index === 1 && "text-paper [-webkit-text-stroke:max(1.25px,0.012em)_var(--text-primary)]",
            )}
            initial={{ y: "108%" }}
            animate={{ y: ready ? "0%" : "108%" }}
            transition={{ delay: 0.15 + index * 0.12, duration: 1.05, ease: EASE_PRINT }}
          >
            {line}
          </motion.span>
        </span>
      </motion.span>
    ))}
  </h1>
);

const Portrait = ({
  portrait,
  ready,
  style,
}: {
  portrait: HeroContent["portrait"];
  ready: boolean;
  style?: { y: MotionValue<string>; scale: MotionValue<number> };
}) => {
  const { x, y } = usePointerParallax(14);
  return (
    <motion.div style={style} className="relative size-full">
      <motion.div style={{ x, y }} className="relative size-full">
        <motion.div
          initial={{ clipPath: "inset(100% 0% 0% 0%)", scale: 1.06 }}
          animate={
            ready ? { clipPath: "inset(0% 0% 0% 0%)", scale: 1 } : { clipPath: "inset(100% 0% 0% 0%)", scale: 1.06 }
          }
          transition={{ delay: 0.35, duration: 1.4, ease: EASE_PRINT }}
          className="relative size-full [mask-image:linear-gradient(to_bottom,#000_78%,transparent)]"
        >
          <Image
            src={portrait.src}
            alt={portrait.alt}
            fill
            priority
            unoptimized
            sizes="50vw"
            className="object-contain object-center"
          />
        </motion.div>
      </motion.div>
    </motion.div>
  );
};

const Stats = ({ stats, ready }: { stats: HeroContent["stats"]; ready: boolean }) =>
  stats.length === 0 ? null : (
    <dl className="grid grid-cols-3 border-t border-ink/15">
      {stats.map((stat, index) => (
        <motion.div
          key={`${stat.label}-${index}`}
          {...rise(ready, 1.15 + index * 0.08, 16)}
          className={cn("flex flex-col gap-2 py-4 pr-4", index > 0 && "border-l border-ink/15 pl-4 sm:pl-6")}
        >
          <dt className="font-technical text-[10px] tracking-[0.14em] text-graphite uppercase sm:text-micro">
            {stat.label}
          </dt>
          <dd className="font-wide text-[clamp(1.4rem,2.6vw,2.4rem)] leading-none font-semibold tabular-nums">
            <StatValue value={stat.value} ready={ready} delay={1.25 + index * 0.1} />
          </dd>
        </motion.div>
      ))}
    </dl>
  );

const Details = ({ hero, ready }: { hero: HeroContent; ready: boolean }) => (
  <div className="flex flex-col gap-6">
    <motion.p
      {...rise(ready, 0.75, 12)}
      className="flex flex-wrap items-center gap-3 font-technical text-micro font-medium uppercase"
    >
      <span className="text-ink">{hero.role}</span>
      <span aria-hidden className="h-px w-14 bg-ink/25" />
      <span className="font-glyph text-graphite">{hero.roleMeta}</span>
    </motion.p>
    <motion.p {...rise(ready, 0.9)} className="max-w-[62ch] font-glyph text-lead text-pretty text-graphite">
      {hero.intro}
    </motion.p>
    <motion.div {...rise(ready, 1.02)} className="flex flex-wrap items-center gap-3">
      <Pill href={hero.primary.href} tone="ink" icon="→">
        {hero.primary.label}
      </Pill>
      <Pill href={hero.secondary.href} tone="line" icon="↗">
        {hero.secondary.label}
      </Pill>
    </motion.div>
  </div>
);

const Frame = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cn("relative mx-auto w-full max-w-[1440px]", className)}>{children}</div>
);

/* ---------- The face ---------- */

const Face = ({ hero, ready, layers }: { hero: HeroContent; ready: boolean; layers: Layers | null }) => (
  <motion.div style={layers?.stage} className="relative overflow-hidden bg-paper lg:h-full">
    {/* Depth field: a faint 12-column grid (the deepest layer: it barely moves). */}
    <motion.div
      aria-hidden
      style={layers?.grid}
      className="pointer-events-none absolute inset-x-0 top-0 -bottom-[6svh] bg-[linear-gradient(to_right,var(--border-ink)_1px,transparent_1px)] bg-size-[calc(100%/12)_100%] opacity-[0.045]"
    />

    {/* Portrait on the right (large screens), centred between the navbar and the bottom edge so its fade ends on the page. */}
    <div className="pointer-events-none absolute top-[11%] right-0 bottom-[6%] hidden w-[42%] lg:block">
      <Portrait portrait={hero.portrait} ready={ready} style={layers?.portrait} />
    </div>

    {/* From lg the content starts just under the corner navbar (no empty band above it). */}
    <Frame className="flex flex-col px-page pt-28 pb-6 sm:pt-32 lg:h-full lg:pt-[clamp(5rem,11svh,6.5rem)] lg:pb-6">
      <div className="flex flex-1 flex-col justify-center gap-[clamp(1.25rem,3.6svh,2.5rem)] lg:max-w-[58%] lg:justify-start">
        <motion.div style={layers?.status} className="w-fit">
          <motion.span
            {...rise(ready, 0.05, 10)}
            className="flex w-fit items-center gap-2.5 rounded-full border border-ink/12 bg-paper/70 px-3.5 py-2 font-technical text-micro uppercase backdrop-blur-sm"
          >
            <StatusDot />
            {hero.status}
          </motion.span>
        </motion.div>
        <motion.div style={layers?.name}>
          <Name lines={hero.lines} drift={layers?.lines ?? []} ready={ready} />
        </motion.div>
        <motion.div style={layers?.details}>
          <Details hero={hero} ready={ready} />
        </motion.div>
      </div>

      {/* Portrait in the flow on phones and tablets. */}
      <div className="relative mt-8 aspect-[1000/1074] w-full max-w-sm self-center lg:hidden">
        <Portrait portrait={hero.portrait} ready={ready} />
      </div>

      <motion.div style={layers?.stats} className="relative mt-6 lg:mt-0 lg:max-w-[52%]">
        <Stats stats={hero.stats} ready={ready} />
      </motion.div>
    </Frame>
  </motion.div>
);

/* ---------- Hero ---------- */

export const Hero = ({ hero }: { hero: HeroContent }) => {
  const ready = useIntroReady();
  const { reducedMotion } = useMotionTheme();
  const wide = useMediaQuery("(min-width: 1024px)");
  const parallax = wide && !reducedMotion;
  const section = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: section, offset: ["start start", "end end"] });
  const layers = useParallax(scrollYProgress);

  return (
    <>
      <section
        ref={section}
        data-cf-section="hero"
        aria-label={hero.lines.join(" ")}
        data-cf-pin={parallax || undefined}
        className="relative"
        style={parallax ? { height: `${100 + PARALLAX_TRAVEL_SVH}svh` } : undefined}
      >
        {parallax ? (
          // Content Forge: the hero shows whole at the very top of its pin.
          <div data-cf-at={0} className="sticky top-0 h-svh overflow-clip">
            <Face hero={hero} ready={ready} layers={layers} />
          </div>
        ) : (
          <Face hero={hero} ready={ready} layers={null} />
        )}
      </section>

      {/* Velocity marquee band, on paper. With parallax it starts one screen up and rises over the pinned hero. */}
      <div
        data-cf-section="hero"
        className={cn(
          "relative overflow-hidden border-y border-ink/10 bg-paper py-6 text-ink sm:py-8",
          // Rising over the pinned hero: a soft shadow on its top edge shows it is in front.
          parallax && "shadow-[0_-30px_60px_-30px_rgb(0_0_0/0.25)]",
        )}
        style={parallax ? { marginTop: `-${PARALLAX_TRAVEL_SVH}svh` } : undefined}
      >
        <VelocitySkew max={3}>
          <Marquee label={hero.marquee.join(", ")} baseSpeed={2.5}>
            {hero.marquee.map((word, index) => (
              <span
                key={`${word}-${index}`}
                className="flex items-center gap-[0.35em] pr-[0.35em] font-wide text-[clamp(2.2rem,6vw,5.5rem)] leading-none font-semibold tracking-[-0.02em] uppercase"
              >
                {index % 2 === 1 ? (
                  <span className="text-transparent [-webkit-text-stroke:max(1px,0.012em)_var(--text-primary)]">
                    {word}
                  </span>
                ) : (
                  word
                )}
                <span aria-hidden className="size-[0.2em] rounded-full bg-ink/25" />
              </span>
            ))}
          </Marquee>
        </VelocitySkew>
      </div>
    </>
  );
};
