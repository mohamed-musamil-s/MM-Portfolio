"use client";

import { animate, motion, type MotionValue, useMotionValue, useSpring } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { EASE_PRINT } from "@/lib/motion/tokens";

/*
 * The chat bot's launcher icon (ASSISTANT_BUSINESS §3, "A living bot"): a small
 * robot head in ink whose antenna tip is the orange live dot. It says hello
 * after load, then does one small thing at random every few seconds (blink,
 * glance, look up, wiggle the antenna, tilt, hop, smile). Its eyes follow a
 * mouse pointer; `excited` (hover or focus on the launcher) makes it smile,
 * hop and wiggle. It rests while the tab is hidden. Static under reduced motion.
 */

const PULSE_SECONDS = 1.8;
const HELLO_DELAY_MS = 1000;
const IDLE_MIN_MS = 2000;
const IDLE_MAX_MS = 4500;
const SMILE_MS = 1600;

/** How far the eyes travel, in viewBox units, and how far away the pointer must be for the full reach. */
const FOLLOW_X = 1.8;
const FOLLOW_Y = 1.4;
const FOLLOW_RANGE_PX = 240;
const GLANCE_X = 2.2;
const LOOK_UP_Y = 1.6;
const TILT_DEG = 8;

/** The mouth morphs between a flat rule and a smile; both use the same commands. */
const MOUTH = {
  calm: "M12.5 21.5Q16 21.5 19.5 21.5",
  smile: "M12 20.5Q16 24.5 20 20.5",
} as const;

type Parts = {
  hop: MotionValue<number>;
  tilt: MotionValue<number>;
  antenna: MotionValue<number>;
  lookX: MotionValue<number>;
  lookY: MotionValue<number>;
  lids: MotionValue<number>;
};

type Side = 1 | -1;

const randomSide = (): Side => (Math.random() < 0.5 ? -1 : 1);
const randomBetween = (min: number, max: number) => min + Math.random() * (max - min);

/** The small moves the robot is made of; each animates one part and returns to rest. */
const movesFor = (parts: Parts) => ({
  blink: () => animate(parts.lids, [1, 0.1, 1], { duration: 0.2 }),
  doubleBlink: () => animate(parts.lids, [1, 0.1, 1, 0.1, 1], { duration: 0.45 }),
  glance: (side: Side) =>
    animate(parts.lookX, [0, side * GLANCE_X, side * GLANCE_X, 0], {
      duration: 1.4,
      times: [0, 0.15, 0.8, 1],
      ease: "easeInOut",
    }),
  lookUp: () =>
    animate(parts.lookY, [0, -LOOK_UP_Y, -LOOK_UP_Y, 0], {
      duration: 1.3,
      times: [0, 0.15, 0.8, 1],
      ease: "easeInOut",
    }),
  wiggle: () => animate(parts.antenna, [0, 18, -14, 8, -4, 0], { duration: 0.8, ease: "easeInOut" }),
  tilt: (side: Side) =>
    animate(parts.tilt, [0, side * TILT_DEG, side * TILT_DEG, 0], {
      duration: 1.6,
      times: [0, 0.2, 0.75, 1],
      ease: "easeInOut",
    }),
  hop: () =>
    animate(parts.hop, [0, -3.5, 0, -1, 0], { duration: 0.6, times: [0, 0.3, 0.55, 0.75, 1], ease: "easeOut" }),
});

type BotFaceProps = { still: boolean; excited: boolean };

export const BotFace = ({ still, excited }: BotFaceProps) => {
  const face = useRef<SVGSVGElement>(null);
  const [smiling, setSmiling] = useState(false);

  const hop = useMotionValue(0);
  const tilt = useMotionValue(0);
  const antenna = useMotionValue(0);
  const lookX = useMotionValue(0);
  const lookY = useMotionValue(0);
  const lids = useMotionValue(1);
  const followX = useSpring(0, { stiffness: 220, damping: 22 });
  const followY = useSpring(0, { stiffness: 220, damping: 22 });

  // Hello after load, then one random move every few seconds while the tab is visible.
  useEffect(() => {
    if (still) return;
    const parts = { hop, tilt, antenna, lookX, lookY, lids };
    const moves = movesFor(parts);
    let idleTimer = 0;
    let smileTimer = 0;

    const smile = () => {
      setSmiling(true);
      window.clearTimeout(smileTimer);
      smileTimer = window.setTimeout(() => setSmiling(false), SMILE_MS);
    };
    const idleMoves = [
      moves.blink,
      moves.blink,
      moves.doubleBlink,
      () => moves.glance(randomSide()),
      () => moves.glance(randomSide()),
      () => {
        moves.lookUp();
        moves.wiggle();
      },
      moves.wiggle,
      () => moves.tilt(randomSide()),
      moves.hop,
      smile,
    ];
    const next = () => {
      idleTimer = window.setTimeout(
        () => {
          if (document.visibilityState === "visible") {
            idleMoves[Math.floor(Math.random() * idleMoves.length)]?.();
          }
          next();
        },
        randomBetween(IDLE_MIN_MS, IDLE_MAX_MS),
      );
    };

    idleTimer = window.setTimeout(() => {
      moves.hop();
      smile();
      next();
    }, HELLO_DELAY_MS);

    return () => {
      window.clearTimeout(idleTimer);
      window.clearTimeout(smileTimer);
      Object.values(parts).forEach((part) => part.stop());
    };
  }, [still, hop, tilt, antenna, lookX, lookY, lids]);

  // Hover or focus on the launcher: a hop and an antenna wiggle (the smile follows `excited`).
  useEffect(() => {
    if (still || !excited) return;
    const moves = movesFor({ hop, tilt, antenna, lookX, lookY, lids });
    moves.hop();
    moves.wiggle();
  }, [still, excited, hop, tilt, antenna, lookX, lookY, lids]);

  // The eyes follow a mouse pointer anywhere on the page; touch screens skip this.
  useEffect(() => {
    if (still || !window.matchMedia("(pointer: fine)").matches) return;
    const onMove = (event: PointerEvent) => {
      const box = face.current?.getBoundingClientRect();
      if (!box) return;
      const dx = event.clientX - (box.left + box.width / 2);
      const dy = event.clientY - (box.top + box.height / 2);
      const distance = Math.hypot(dx, dy);
      const reach = distance < 1 ? 0 : Math.min(1, distance / FOLLOW_RANGE_PX) / distance;
      followX.set(dx * reach * FOLLOW_X);
      followY.set(dy * reach * FOLLOW_Y);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [still, followX, followY]);

  const happy = !still && (excited || smiling);

  return (
    <svg
      ref={face}
      aria-hidden
      viewBox="0 0 32 32"
      className="size-9 overflow-visible"
      fill="none"
      stroke="currentColor"
    >
      {/* The whole robot hops and tilts from the bottom of its head. */}
      <motion.g style={{ y: hop, rotate: tilt, transformBox: "view-box", transformOrigin: "16px 25px" }}>
        {/* Antenna, with the live dot on its tip; it wiggles from its base. */}
        <motion.g style={{ rotate: antenna, transformBox: "view-box", transformOrigin: "16px 10px" }}>
          <path d="M16 6.5V10" strokeWidth={2} strokeLinecap="square" />
          {still ? null : (
            <motion.circle
              cx={16}
              cy={4}
              r={2.6}
              className="fill-signal"
              stroke="none"
              style={{ transformBox: "fill-box", transformOrigin: "center" }}
              animate={{ scale: [1, 2.4], opacity: [0.5, 0] }}
              transition={{ duration: PULSE_SECONDS, repeat: Infinity, ease: "easeOut" }}
            />
          )}
          <circle cx={16} cy={4} r={2.6} className="fill-signal" stroke="none" />
        </motion.g>

        {/* Head and ears. */}
        <rect x={6} y={10} width={20} height={15} strokeWidth={2} />
        <path d="M3 15v5M29 15v5" strokeWidth={2} strokeLinecap="square" />

        {/* Eyes: follow the pointer, glance on their own, and blink. */}
        <motion.g style={{ x: followX, y: followY }}>
          <motion.g style={{ x: lookX, y: lookY }}>
            <motion.g style={{ scaleY: lids, transformBox: "view-box", transformOrigin: "16px 17px" }}>
              <rect x={10.5} y={15} width={3.2} height={4} className="fill-ink" stroke="none" />
              <rect x={18.3} y={15} width={3.2} height={4} className="fill-ink" stroke="none" />
            </motion.g>
          </motion.g>
        </motion.g>

        {/* Mouth: a flat rule that curves into a smile. */}
        <motion.path
          d={MOUTH.calm}
          initial={false}
          animate={{ d: happy ? MOUTH.smile : MOUTH.calm }}
          transition={{ duration: 0.25, ease: EASE_PRINT }}
          strokeWidth={2}
          strokeLinecap="square"
        />
      </motion.g>
    </svg>
  );
};
