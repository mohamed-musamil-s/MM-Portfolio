import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/shared/cn";

type CssInkRevealProps = {
  as?: "h1" | "h2" | "p" | "div";
  /** One masked line per entry. Omit to reveal `children` as a single block. */
  lines?: readonly ReactNode[];
  children?: ReactNode;
  className?: string;
  /** Applied to each line's mask (e.g. bottom padding so descenders are not clipped). */
  lineClassName?: string;
  /** Seconds before the first line starts. */
  delay?: number;
  stagger?: number;
};

const DEFAULT_STAGGER = 0.09;

/**
 * The ink-stamp reveal of <InkReveal>, in CSS only (`animate-ink-in`): it plays from the
 * server HTML, so the text shows even when JavaScript never runs (the offline page, served
 * from the service worker's saved copy). Still under reduced motion.
 */
export const CssInkReveal = ({
  as: Tag = "div",
  lines,
  children,
  className,
  lineClassName,
  delay = 0,
  stagger = DEFAULT_STAGGER,
}: CssInkRevealProps) => {
  const items: readonly ReactNode[] = lines ?? [children];
  // Masks must be phrasing content inside headings/paragraphs, but may wrap block content inside a div.
  const Mask = Tag === "div" ? "div" : "span";

  return (
    <Tag className={className}>
      {items.map((item, index) => {
        const timing: CSSProperties = { animationDelay: `${delay + index * stagger}s` };
        return (
          <Mask key={index} className={cn("block overflow-hidden", lineClassName)}>
            <Mask className="block motion-safe:animate-ink-in" style={timing}>
              {item}
            </Mask>
            {index < items.length - 1 ? " " : null}
          </Mask>
        );
      })}
    </Tag>
  );
};
