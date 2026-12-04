"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/studio/ui/button";
import { cn } from "@/lib/shared/cn";
import { fill } from "@/lib/shared/database/view";
import type { StudioShellContent } from "@/lib/shared/content/studio-shell-schema";
import { useAtlasNavigation } from "./AtlasNavigation";

type Copy = StudioShellContent["database"]["documents"];

/** Previous / "Page 2 of 5" / Next, under a list that spans pages; each page is an address. */
export const Pager = ({
  page,
  pages,
  hrefFor,
  copy,
}: {
  page: number;
  pages: number;
  hrefFor: (page: number) => string;
  copy: Copy;
}) => {
  const { linkClick } = useAtlasNavigation();
  if (pages <= 1) {
    return null;
  }
  const label = fill(copy.page, { page, pages });
  const step = (target: number, text: string, disabled: boolean, before: boolean) => {
    const Icon = before ? ChevronLeft : ChevronRight;
    const body = (
      <>
        {before ? <Icon aria-hidden /> : null}
        {text}
        {before ? null : <Icon aria-hidden />}
      </>
    );
    if (disabled) {
      return (
        <span
          aria-disabled
          className={cn(buttonVariants({ variant: "outline", size: "sm" }), "pointer-events-none opacity-50")}
        >
          {body}
        </span>
      );
    }
    const href = hrefFor(target);
    return (
      <Link
        href={href}
        onClick={linkClick(href)}
        scroll={false}
        className={buttonVariants({ variant: "outline", size: "sm" })}
      >
        {body}
      </Link>
    );
  };
  return (
    <nav aria-label={label} className="flex items-center justify-between gap-3 border-t border-border px-5 py-3">
      {step(page - 1, copy.previous, page <= 1, true)}
      <span className="text-xs text-muted-foreground tabular-nums">{label}</span>
      {step(page + 1, copy.next, page >= pages, false)}
    </nav>
  );
};
