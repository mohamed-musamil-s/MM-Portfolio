"use client";

import { motion } from "motion/react";
import { EASE_PRINT } from "@/lib/motion/tokens";
import type { AssistantLink } from "@/lib/shared/assistant/engine";
import type { AssistantContent } from "@/lib/shared/content/assistant-schema";
import { isDownloadHref } from "@/lib/shared/downloads";

/*
 * Share cards under a chat bot answer (ASSISTANT_BUSINESS §3, §4b): the resume
 * file, profile links and the email address. A small icon that matches the
 * link sits by the name; on the right, one icon button for the action
 * (download, open, email).
 */

type Copy = AssistantContent["share"];
type Glyph = { d: string; filled?: boolean };

/** Brand marks (Simple Icons, CC0) for links whose host is known. */
const BRANDS: Record<string, Glyph> = {
  "linkedin.com": {
    filled: true,
    d: "M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z",
  },
  "github.com": {
    filled: true,
    d: "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12",
  },
};

const KIND_GLYPHS: Record<AssistantLink["kind"], Glyph> = {
  file: { d: "M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 15h5M10 18h3" },
  link: { d: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7L12 6.4M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" },
  email: { d: "M3 6h18v12H3zM3 6l9 7 9-7" },
};

/** The action's own icon: download for a file, open for a link, send for the address. */
const ACTION_GLYPHS: Record<AssistantLink["kind"], Glyph> = {
  file: { d: "M12 4v11M7 10l5 5 5-5M5 20h14" },
  link: { d: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" },
  email: { d: "M21 3 3 10.5l7 2.5 2.5 7zM10 13 21 3" },
};

const ACTION_LABEL = { file: "download", link: "open", email: "email" } as const;

const Icon = ({ glyph, className }: { glyph: Glyph; className: string }) => (
  <svg
    aria-hidden
    viewBox="0 0 24 24"
    className={className}
    fill={glyph.filled ? "currentColor" : "none"}
    stroke={glyph.filled ? "none" : "currentColor"}
    strokeWidth="1.9"
  >
    <path strokeLinecap="square" strokeLinejoin="miter" d={glyph.d} />
  </svg>
);

const hostOf = (href: string) => {
  try {
    return new URL(href).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

/** The brand mark when the link goes to a known site, else the kind's icon. */
const nameGlyph = (link: AssistantLink): Glyph => {
  if (link.kind !== "link") return KIND_GLYPHS[link.kind];
  return BRANDS[hostOf(link.href)] ?? KIND_GLYPHS.link;
};

/** Where the action button goes: a site download saves in place, other links open a new tab. */
const actionTarget = (link: AssistantLink) => {
  if (link.kind === "email") return {};
  if (isDownloadHref(link.href)) return { download: "" };
  return { target: "_blank", rel: "noopener noreferrer" };
};

/** Content values may end in an arrow ("Download PDF ↓"); the buttons already say that. */
const cleanValue = (value: string) => value.replace(/\s*[↗↓→↘⇣]+\s*$/u, "");

const ShareCard = ({
  link,
  copy,
  still,
  index,
}: {
  link: AssistantLink;
  copy: Copy;
  still: boolean;
  index: number;
}) => {
  const action = copy[ACTION_LABEL[link.kind]];
  return (
    <motion.li
      initial={still ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: 0.15 + index * 0.06, ease: EASE_PRINT }}
      className="flex items-center gap-2 border border-rule bg-paper py-2 pr-2 pl-3.5"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-2 text-ink">
          <Icon glyph={nameGlyph(link)} className="size-5 shrink-0" />
          <span className="truncate text-[0.9rem] leading-tight font-bold">{link.label}</span>
        </span>
        <span className="truncate font-technical text-[0.62rem] text-graphite">{cleanValue(link.value)}</span>
      </span>
      <a
        href={link.href}
        {...actionTarget(link)}
        aria-label={`${action}: ${link.label}`}
        title={action}
        className="grid size-8 shrink-0 place-items-center bg-ink text-paper transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <Icon glyph={ACTION_GLYPHS[link.kind]} className="size-4" />
      </a>
    </motion.li>
  );
};

type ShareCardsProps = { links: AssistantLink[]; copy: Copy; still: boolean };

export const ShareCards = ({ links, copy, still }: ShareCardsProps) => (
  <ul className="flex w-full flex-col gap-2">
    {links.map((link, index) => (
      <ShareCard key={link.href} link={link} copy={copy} still={still} index={index} />
    ))}
  </ul>
);
