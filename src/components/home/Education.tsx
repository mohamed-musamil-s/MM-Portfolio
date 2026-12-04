"use client";

import { motion } from "motion/react";
import type { CSSProperties } from "react";
import { cn } from "@/lib/shared/cn";
import type { HomeContent } from "@/lib/shared/content/home-schema";
import { Section, SectionHeader } from "./section-kit";

/*
 * Education (docs/screens/HOME_BUSINESS.md §6.3): certificates.
 * Each qualification is a paper certificate: a double hairline frame, "Nº 01"
 * and the years on top, the kicker over a signal rule, the degree large, the
 * school, a signature line, and the badge as an orange wax seal.
 * From xl: the certificates overlap like documents on a desk, oldest at the
 * back, each one a step lower and to the right, tilted alternately; hovering
 * one brings it to the front. Tablet: side by side. Phones: stacked. Each is
 * tilted a touch.
 * Motion: the first time the section comes into view, the certificates drop
 * onto the pile one after another (back one first), settling from a little
 * higher and more tilted on a soft spring; then each seal stamps down.
 * Reduced motion: they are simply there. From lg the section is one screen
 * tall: a compact header, and the certificates' spacing, title and seal scale
 * with the screen height so the pile fits under it.
 */

type Education = HomeContent["education"];
type Item = Education["items"][number];

/** The first four-digit year of a range ("2018 — 2021" → 2018); 0 when there is none. */
const firstYear = (range: string) => Number(range.match(/\d{4}/)?.[0] ?? 0);

const serialOf = (index: number) => String(index + 1).padStart(2, "0");

/** Lands softly, a little overshoot at most: calm, not bouncy. */
const SETTLE = { type: "spring", stiffness: 110, damping: 19, mass: 1 } as const;
const VIEW = { once: true, margin: "0px 0px -18% 0px" } as const;
/** Seconds between one certificate landing and the next. */
const STAGGER = 0.18;

/** The badge as a wax seal: an orange disc with a stitched ring. It stamps down after its certificate lands. */
const Seal = ({ badge, delay }: { badge: string; delay: number }) => (
  <motion.span
    initial={{ scale: 1.35, rotate: -14, opacity: 0 }}
    whileInView={{ scale: 1, rotate: 0, opacity: 1 }}
    viewport={VIEW}
    transition={{ ...SETTLE, stiffness: 260, damping: 18, delay }}
    aria-hidden
    className="relative grid size-22 shrink-0 place-items-center rounded-full bg-signal text-paper shadow-[inset_0_-6px_12px_rgb(0_0_0/0.18),0_10px_20px_-10px_rgb(0_0_0/0.45)] sm:size-26 lg:size-[clamp(3.75rem,11svh,6.5rem)]"
  >
    <span className="absolute inset-1.5 rounded-full border border-dashed border-paper/60" />
    <span className="absolute inset-3.5 rounded-full border border-paper/30" />
    <span className="relative font-wide text-xl font-bold tracking-tight uppercase sm:text-2xl lg:text-[clamp(1rem,2.8svh,1.5rem)]">
      {badge}
    </span>
  </motion.span>
);

/**
 * `underneath`: a certificate further down the pile (from xl). The one on top covers its right
 * side, so its text and seal sit on the left, where it shows.
 */
const Certificate = ({
  item,
  serial,
  kicker,
  underneath,
  order,
}: {
  item: Item;
  serial: string;
  kicker: string;
  underneath: boolean;
  /** Position in the landing sequence (0 lands first). */
  order: number;
}) => (
  <motion.article
    initial={{ opacity: 0, y: 64, rotate: order % 2 === 0 ? -3 : 3 }}
    whileInView={{ opacity: 1, y: 0, rotate: 0 }}
    viewport={VIEW}
    transition={{ ...SETTLE, delay: order * STAGGER, opacity: { duration: 0.5, delay: order * STAGGER } }}
    className="h-full bg-paper p-2.5 shadow-[0_34px_70px_-34px_rgb(0_0_0/0.5)] ring-1 ring-ink/10 sm:p-3.5"
  >
    {/* Double frame: a strong outer rule, a faint inner one. */}
    <div className="h-full border border-ink/75 p-1">
      <div className="flex h-full flex-col gap-8 border border-ink/20 px-5 py-6 sm:gap-10 sm:px-10 sm:py-9 lg:gap-[clamp(0.75rem,3svh,2.5rem)] lg:py-[clamp(0.75rem,3svh,2.25rem)]">
        <div className="flex items-center justify-between gap-4 font-technical text-micro text-graphite uppercase">
          <span>
            Nº <span className="text-ink tabular-nums">{serial}</span>
          </span>
          <span className="text-ink tabular-nums">{item.year}</span>
        </div>

        <div
          className={cn(
            "flex flex-col items-center gap-4 text-center",
            underneath && "xl:max-w-[72%] xl:items-start xl:text-left",
          )}
        >
          <span className="font-technical text-micro text-graphite uppercase">{kicker}</span>
          <span aria-hidden className="h-0.5 w-14 bg-signal" />
          <h3 className="font-wide text-h2 leading-[1.04] text-balance uppercase lg:text-[clamp(1.5rem,min(2.8vw,5svh),2.75rem)]">
            {item.title}
          </h3>
          <p className="text-lg text-graphite">{item.org}</p>
        </div>

        <div
          className={cn(
            "mt-auto flex items-end justify-between gap-6",
            underneath && "xl:flex-row-reverse xl:justify-end",
          )}
        >
          <div className="flex min-w-0 flex-col gap-2">
            <span aria-hidden className="h-px w-36 bg-ink/60 sm:w-56" />
            <span className="truncate font-technical text-micro text-graphite uppercase">{item.org}</span>
          </div>
          <Seal badge={item.badge} delay={order * STAGGER + 0.45} />
        </div>
      </div>
    </div>
  </motion.article>
);

export const Education = ({ education }: { education: Education }) => {
  // Oldest first: it lies at the back of the pile, the latest on top.
  const items = [...education.items].sort((a, b) => firstYear(a.year) - firstYear(b.year));

  return (
    <Section id="education" screen>
      <SectionHeader header={education.header} compact="lg" />
      <ol className="flex flex-col gap-10 md:grid md:grid-cols-2 md:items-start md:gap-6 xl:grid-cols-1 xl:gap-0 xl:pb-2">
        {items.map((item, index) => (
          <li
            key={`${item.title}-${index}`}
            // From xl: every certificate shares one grid cell, each a step lower and to the right.
            // The sideways steps share 43% of the width, however many certificates there are.
            style={{ "--step": index, "--shift": index / Math.max(1, items.length - 1) } as CSSProperties}
            className={cn(
              "relative xl:col-start-1 xl:row-start-1 xl:mt-[calc(var(--step)*clamp(2rem,6.5svh,7rem))] xl:ml-[calc(var(--shift)*43%)] xl:w-[57%] xl:hover:z-20",
              index % 2 === 0 ? "-rotate-1 xl:-rotate-2" : "rotate-1 xl:rotate-[1.5deg]",
            )}
          >
            <Certificate
              item={item}
              serial={serialOf(index)}
              kicker={education.kicker}
              underneath={index < items.length - 1}
              order={index}
            />
          </li>
        ))}
      </ol>
    </Section>
  );
};
