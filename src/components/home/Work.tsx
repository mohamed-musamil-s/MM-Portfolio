"use client";

import { motion, useScroll, useTransform, type MotionValue } from "motion/react";
import Image from "next/image";
import { useRef } from "react";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useMotionTheme } from "@/hooks/useMotionTheme";
import { cn } from "@/lib/shared/cn";
import type { HomeContent } from "@/lib/shared/content/home-schema";
import { Reveal, Section, SectionHeader } from "./section-kit";

/*
 * Selected work (docs/screens/HOME_BUSINESS.md §6.5): a deck of case cards.
 * Large screens: one pinned screen, like Skills. The compact header stays at
 * the top and the cards stack in the stage under it: as you scroll each card
 * slides up over the one before, the cards underneath settle back (smaller,
 * dimmed) so the deck reads as a stack, and each image zooms out of a close
 * crop as its card arrives. Phones and reduced motion: the same cards simply
 * follow each other.
 */

type Work = HomeContent["work"];
type Project = Work["projects"][number];

/** Card colours, alternating down the deck. */
const TONES = [
  {
    card: "border-paper/10 bg-ink text-paper",
    muted: "text-paper/60",
    chip: "border-paper/20",
    ghost: "[-webkit-text-stroke:1.5px_rgb(255_255_255/0.35)]",
  },
  {
    card: "border-ink/10 bg-newsprint text-ink",
    muted: "text-graphite",
    chip: "border-ink/15",
    ghost: "[-webkit-text-stroke:1.5px_var(--text-primary)]",
  },
] as const;

/** How much smaller each card underneath ends up, per card above it. */
const SETTLE_STEP = 0.045;
/** Space between the stacked cards' top edges. */
const STACK_OFFSET_REM = 1.5;
/** Scroll (in svh) spent bringing in each card after the first while the deck is pinned. */
const SVH_PER_CARD = 90;
/** Share of the pinned scroll spent on the arrivals; the rest holds the finished stack. */
const ARRIVALS = 0.88;

type Motion = {
  scale?: MotionValue<number>;
  dim?: MotionValue<number>;
  imageScale?: MotionValue<number>;
};

/** One case: the story on the left, the picture on the right. `fit`: sized to the pinned stage. */
const CaseArticle = ({
  project,
  index,
  total,
  fit,
  motion: values = {},
}: {
  project: Project;
  index: number;
  total: number;
  fit: boolean;
  motion?: Motion;
}) => {
  const tone = TONES[index % TONES.length] ?? TONES[0];
  return (
    <motion.article
      style={{ scale: values.scale }}
      className={cn(
        "relative grid w-full origin-top grid-cols-[minmax(0,1fr)] gap-8 overflow-hidden rounded-[2rem] border p-6 sm:p-10 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-12",
        fit && "h-full lg:gap-[clamp(1.5rem,4svh,3rem)] lg:p-[clamp(1.25rem,4svh,2.5rem)]",
        tone.card,
      )}
    >
      {/* Left: the case. */}
      <div className={cn("relative z-10 flex min-h-0 flex-col gap-6", fit && "lg:gap-[clamp(0.5rem,2.2svh,1.5rem)]")}>
        <div className={cn("flex items-center justify-between font-technical text-micro uppercase", tone.muted)}>
          <span>{project.category}</span>
          <span>
            {project.index} / {String(total).padStart(2, "0")}
          </span>
        </div>
        <span
          aria-hidden
          className={cn(
            "font-wide text-[clamp(3.5rem,min(9vw,13svh),8.5rem)] leading-[0.8] font-semibold text-transparent",
            fit && "lg:text-[clamp(2.5rem,min(8vw,10svh),7rem)]",
            tone.ghost,
          )}
        >
          {project.index}
        </span>
        <h3
          className={cn(
            "font-wide text-[clamp(1.4rem,6vw,2.4rem)] leading-[0.95] font-semibold tracking-[-0.02em] [overflow-wrap:anywhere] uppercase lg:text-[clamp(1.9rem,3.4vw,3.4rem)]",
            fit && "lg:text-[clamp(1.5rem,min(3.4vw,6svh),3.4rem)]",
          )}
        >
          {project.title}
        </h3>
        <p
          className={cn(
            "max-w-[62ch] font-glyph text-[1.02rem] leading-[1.65]",
            fit && "lg:text-[clamp(0.88rem,2svh,1.02rem)] lg:leading-[1.55]",
            tone.muted,
          )}
        >
          {project.summary}
        </p>
        <div className="mt-auto flex flex-wrap items-center gap-2">
          {project.tags.map((tag) => (
            <span
              key={tag}
              className={cn("rounded-full border px-3 py-1 font-technical text-micro uppercase", tone.chip)}
            >
              {tag}
            </span>
          ))}
          <span className={cn("ml-auto font-technical text-micro uppercase", tone.muted)}>{project.period}</span>
        </div>
      </div>

      {/* Right: the picture, zooming out as the card lands. */}
      <div className="relative aspect-[16/10] min-h-0 overflow-hidden rounded-[1.25rem] lg:aspect-auto">
        <motion.div style={{ scale: values.imageScale }} className="absolute inset-0">
          <Image
            src={project.image.src}
            alt={project.image.alt}
            fill
            unoptimized
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="object-cover"
          />
        </motion.div>
      </div>

      {/* The dim that falls over a card once the next one covers it. */}
      {values.dim ? (
        <motion.span
          aria-hidden
          style={{ opacity: values.dim }}
          className="pointer-events-none absolute inset-0 z-20 bg-ink"
        />
      ) : null}
    </motion.article>
  );
};

/** A card in the pinned deck: it rises into its place in the stack, then settles back as later cards cover it. */
const DeckCard = ({
  project,
  index,
  total,
  progress,
}: {
  project: Project;
  index: number;
  total: number;
  progress: MotionValue<number>;
}) => {
  const steps = Math.max(1, total - 1);
  // Clamped: scroll-linked ranges must stay within 0–1.
  const at = (step: number) => Math.min(1, (step / steps) * ARRIVALS);
  const first = index === 0;
  const last = index === total - 1;
  // Arrival: from a full screen below into place, so it never peeks in early (the first card starts in place).
  const arrive: [number, number] = first ? [0, 0.001] : [at(index - 1), at(index)];
  const y = useTransform(progress, arrive, first ? ["0svh", "0svh"] : ["100svh", "0svh"]);
  const imageScale = useTransform(progress, arrive, first ? [1, 1] : [1.35, 1]);
  // Settling back under the cards that follow.
  // (The last card never settles; its range must still be a real span.)
  const scale = useTransform(progress, last ? [ARRIVALS, 1] : [at(index), ARRIVALS], [
    1,
    1 - (total - 1 - index) * SETTLE_STEP,
  ]);
  const dim = useTransform(progress, last ? [ARRIVALS, 1] : [at(index), at(index + 1)], [0, last ? 0 : 0.55]);
  return (
    <motion.div
      // Content Forge: the pin's progress at which this card has landed on the stack.
      data-cf-at={first ? 0 : at(index)}
      style={{
        y,
        top: `${index * STACK_OFFSET_REM}rem`,
        height: `calc(100% - ${(total - 1) * STACK_OFFSET_REM}rem)`,
      }}
      className="absolute inset-x-0"
    >
      <CaseArticle project={project} index={index} total={total} fit motion={{ scale, dim, imageScale }} />
    </motion.div>
  );
};

const PinnedWork = ({ work }: { work: Work }) => {
  const section = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: section, offset: ["start start", "end end"] });
  const total = work.projects.length;
  const travel = (Math.max(1, total - 1) * SVH_PER_CARD) / ARRIVALS;
  return (
    <section
      ref={section}
      id="work"
      data-cf-section="work"
      data-cf-pin
      className="relative scroll-mt-20 bg-paper"
      style={{ height: `${100 + travel}svh` }}
    >
      <div className="sticky top-0 flex h-svh flex-col overflow-clip px-page pt-[5.5rem] pb-6">
        <div className="mx-auto flex min-h-0 w-full max-w-[1440px] flex-1 flex-col">
          <SectionHeader header={work.header} compact />
          <div className="relative min-h-0 flex-1">
            {work.projects.map((project, index) => (
              <DeckCard key={project.index} project={project} index={index} total={total} progress={scrollYProgress} />
            ))}
          </div>
          {work.note ? (
            <p className="mt-3 shrink-0 font-technical text-micro text-graphite uppercase">{work.note}</p>
          ) : null}
        </div>
      </div>
    </section>
  );
};

export const Work = ({ work }: { work: Work }) => {
  const wide = useMediaQuery("(min-width: 1024px)");
  const { reducedMotion } = useMotionTheme();
  if (wide && !reducedMotion) {
    return <PinnedWork work={work} />;
  }
  const total = work.projects.length;
  return (
    <Section id="work">
      <SectionHeader header={work.header} />
      <div className="flex flex-col gap-6">
        {work.projects.map((project, index) => (
          <Reveal key={project.index} delay={0.05}>
            <CaseArticle project={project} index={index} total={total} fit={false} />
          </Reveal>
        ))}
      </div>
      {work.note ? (
        <Reveal y={0} className="mt-8 font-technical text-micro text-graphite uppercase">
          {work.note}
        </Reveal>
      ) : null}
    </Section>
  );
};
