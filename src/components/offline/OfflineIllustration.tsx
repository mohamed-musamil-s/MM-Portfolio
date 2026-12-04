"use client";

import { motion } from "motion/react";
import { CropMarks } from "@/components/motion/CropMarks";
import { RegistrationMark } from "@/components/motion/RegistrationMark";
import { useMotionTheme } from "@/hooks/useMotionTheme";
import { EASE_PRINT } from "@/lib/motion/tokens";
import { cn } from "@/lib/shared/cn";

/*
 * The offline drawing (docs/screens/OFFLINE_BUSINESS.md §4, §5): an ink cable
 * curling in from the left to a plug, a wall socket on the right, and in the gap
 * one orange spark. Idle, the plug sways; on each check it reaches for the
 * socket and springs back; when the connection returns it plugs in, the spark
 * goes out and the socket's light turns on. Static under reduced motion.
 *
 * The entrance is CSS (wrapper <g>s with `animate-*`), so the drawing is complete in the
 * server HTML even if the page never hydrates; motion only drives the live states.
 */

export type DrawingPhase = "offline" | "checking" | "online";

/** How far the plug travels to sit in the socket, and how far it reaches on a check. */
const PLUG_IN = 80;
const REACH = 30;
const CABLE_SECONDS = 1.2;
const SWAY_SECONDS = 3.2;
const TRY_SECONDS = 0.7;

/**
 * The cable, from the floor at the left edge to the plug's boot. Its points
 * follow the plug by a share that grows along the cable, so it stays attached
 * and keeps its curl wherever the plug is. Same commands for every reach, so
 * the shape can morph.
 */
const cablePath = (reach: number) => {
  const at = (x: number, share: number) => Math.round((x + reach * share) * 10) / 10;
  return [
    "M0 244",
    `C56 244 ${at(92, 0.1)} 236 ${at(104, 0.15)} 214`,
    `C${at(116, 0.2)} 192 ${at(84, 0.3)} 170 ${at(104, 0.35)} 156`,
    `C${at(124, 0.45)} 142 ${at(148, 0.6)} 176 ${at(168, 0.7)} 166`,
    `C${at(182, 0.85)} 159 ${at(186, 0.95)} 150 ${at(196, 1)} 150`,
  ].join(" ");
};

const CABLE = { offline: cablePath(0), reaching: cablePath(REACH), online: cablePath(PLUG_IN) };

/** A bolt drawn around (0, 0). */
const SPARK = "M2 -18L-8 2H0L-4 18L10 -4H2L8 -18Z";

const HALFTONE = [0, 1, 2].flatMap((row) =>
  Array.from({ length: 8 - row * 2 }, (_, index) => ({ x: 220 + row * 8 + index * 8, y: 198 + row * 8 })),
);

const WALL_HATCH = Array.from({ length: 14 }, (_, index) => 32 + index * 16);

const CONNECT_TICKS = ["M344 96L334 86", "M354 92L352 78", "M338 106L324 104"];

type OfflineIllustrationProps = {
  code: string;
  phase: DrawingPhase;
  className?: string;
};

export const OfflineIllustration = ({ code, phase, className }: OfflineIllustrationProps) => {
  const { reducedMotion: still } = useMotionTheme();
  const online = phase === "online";
  const reaching = phase === "checking" && !still;

  const plugX = online ? PLUG_IN : reaching ? [0, REACH, 0] : 0;
  const cable = online ? CABLE.online : reaching ? [CABLE.offline, CABLE.reaching, CABLE.offline] : CABLE.offline;
  const move = reaching
    ? { duration: TRY_SECONDS, times: [0, 0.4, 1], ease: EASE_PRINT }
    : { type: "spring" as const, stiffness: 260, damping: 24 };

  return (
    <div aria-hidden className={cn("pointer-events-none relative flex flex-col gap-3 print:hidden", className)}>
      <div className="flex items-center gap-3">
        <RegistrationMark breathe={false} className="size-4 sm:size-4" />
        <span className="truncate font-technical text-micro text-graphite uppercase">{code}</span>
      </div>
      <div className="relative border border-rule">
        <CropMarks />
        <svg viewBox="0 0 480 280" className="block h-auto w-full overflow-visible" fill="none">
          {/* Floor and wall, with print hatching behind the wall line. */}
          <path d="M0 256H400" className="stroke-ink/20" strokeWidth={1} />
          <g className="stroke-ink/35" strokeWidth={1}>
            {WALL_HATCH.map((y) => (
              <path key={y} d={`M400 ${y + 12}L414 ${y}`} />
            ))}
          </g>
          <path d="M400 24V256" className="stroke-ink" strokeWidth={2} />

          {/* Halftone under the plug instead of a shadow. */}
          <g className="fill-ink/20">
            {HALFTONE.map((dot) => (
              <circle key={`${dot.x}-${dot.y}`} cx={dot.x} cy={dot.y} r={1.6} />
            ))}
          </g>

          {/* Gap between plug and socket: a construction line and the spark (pops in last). */}
          <g className="motion-safe:animate-fade-in" style={{ animationDelay: `${CABLE_SECONDS + 0.2}s` }}>
            <motion.g initial={false} animate={{ opacity: online ? 0 : 1 }} transition={{ duration: 0.2 }}>
              <path d="M302 150H356" className="stroke-ink/30" strokeWidth={1.5} strokeDasharray="3 5" />
              <g transform="translate(329 150)">
                <motion.path
                  d={SPARK}
                  className="fill-signal"
                  style={{ transformBox: "fill-box", transformOrigin: "center" }}
                  animate={still || online ? undefined : { opacity: [1, 0.25, 1, 0.6, 1], scale: [1, 0.9, 1.08, 1] }}
                  transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
                />
              </g>
            </motion.g>
          </g>

          {/* The cable wipes in from the left and follows the plug. */}
          <g className="motion-safe:animate-wipe-in">
            <motion.path
              d={CABLE.offline}
              className="stroke-ink"
              strokeWidth={5}
              strokeLinecap="round"
              initial={false}
              animate={{ d: cable }}
              transition={{ d: move }}
            />
          </g>

          {/* The plug: drops onto the cable's end, sways, reaches, plugs in. */}
          <g className="motion-safe:animate-drop-in" style={{ animationDelay: `${CABLE_SECONDS - 0.4}s` }}>
            <motion.g initial={false} animate={{ x: plugX }} transition={{ x: move }}>
              <motion.g
                style={{ transformBox: "view-box", transformOrigin: "196px 150px" }}
                animate={still || online ? { rotate: 0 } : { rotate: [-2.5, 2.5] }}
                transition={
                  still || online
                    ? { duration: 0.3 }
                    : { duration: SWAY_SECONDS / 2, repeat: Infinity, repeatType: "reverse", ease: "easeInOut" }
                }
              >
                <rect x={196} y={138} width={16} height={24} className="fill-ink" />
                <rect x={217} y={123} width={64} height={64} className="fill-ink" />
                <rect x={212} y={118} width={64} height={64} className="fill-paper stroke-ink" strokeWidth={2} />
                <path d="M228 132V168M240 132V168" className="stroke-ink/40" strokeWidth={2} />
                <rect x={276} y={133} width={26} height={8} className="fill-ink" />
                <rect x={276} y={159} width={26} height={8} className="fill-ink" />
              </motion.g>
            </motion.g>
          </g>

          {/* The socket on the wall; its light turns on when connected. */}
          <g className="motion-safe:animate-slide-in" style={{ animationDelay: "0.5s" }}>
            <rect x={372} y={95} width={14} height={9} className={online ? "fill-signal" : "fill-paper"} />
            <rect x={372} y={95} width={14} height={9} className="stroke-ink" strokeWidth={1.5} />
            <rect x={356} y={104} width={44} height={92} className="fill-paper stroke-ink" strokeWidth={2} />
            <rect x={356} y={134} width={8} height={6} className="fill-ink" />
            <rect x={356} y={160} width={8} height={6} className="fill-ink" />
            <g className="stroke-ink" strokeWidth={1.5}>
              <circle cx={380} cy={118} r={3.5} />
              <path d="M377.5 120.5L382.5 115.5" />
              <circle cx={380} cy={182} r={3.5} />
              <path d="M377.5 184.5L382.5 179.5" />
            </g>
          </g>

          {/* Three ink ticks flash when the plug goes in. */}
          {online && !still ? (
            <g className="stroke-ink" strokeWidth={2} strokeLinecap="square">
              {CONNECT_TICKS.map((d, index) => (
                <motion.path
                  key={d}
                  d={d}
                  initial={{ pathLength: 0, opacity: 1 }}
                  animate={{ pathLength: 1, opacity: [1, 1, 0] }}
                  transition={{ duration: 0.9, delay: 0.25 + index * 0.06, ease: EASE_PRINT }}
                />
              ))}
            </g>
          ) : null}
        </svg>
      </div>
    </div>
  );
};
