"use client";

import { Lock, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Input } from "@/components/studio/ui/input";
import { cn } from "@/lib/shared/cn";
import { lockReason } from "@/lib/shared/database/edit";
import { atlasHref, type AtlasView } from "@/lib/shared/database/query";
import { formatBytes, type CollectionSummary } from "@/lib/shared/database/view";
import type { StudioShellContent } from "@/lib/shared/content/studio-shell-schema";
import { useAtlasNavigation } from "./AtlasNavigation";

type Copy = StudioShellContent["database"]["collections"];

const NUMBER = new Intl.NumberFormat("en");

/**
 * The collections rail: every collection with its count and a bar for its share of the
 * largest one; the filter narrows by name. Switching collection keeps the view and
 * clears the search and filters.
 */
export const CollectionList = ({
  collections,
  selected,
  view,
  copy,
  lockedLabel,
}: {
  collections: CollectionSummary[];
  selected: string | null;
  view: AtlasView;
  copy: Copy;
  /** Shown on read-only collections' lock. */
  lockedLabel: string;
}) => {
  const [filter, setFilter] = useState("");
  const { opening, linkClick } = useAtlasNavigation();
  // The clicked collection lights up at once, before its documents arrive.
  const current = opening ?? selected;
  const largest = Math.max(1, ...collections.map((collection) => collection.count));
  const query = filter.trim().toLowerCase();
  const shown = query ? collections.filter((collection) => collection.name.toLowerCase().includes(query)) : collections;

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder={copy.filter}
          aria-label={copy.filter}
          className="h-8 pl-8 text-xs"
        />
      </div>
      {collections.length === 0 ? (
        <p className="py-4 text-xs text-muted-foreground">{copy.empty}</p>
      ) : shown.length === 0 ? (
        <p className="py-4 text-xs text-muted-foreground">{copy.noMatch}</p>
      ) : (
        <nav aria-label={copy.title} className="-mx-1 max-h-72 overflow-y-auto px-1 lg:max-h-none">
          <ul className="flex flex-col gap-0.5">
            {shown.map((collection) => {
              const active = collection.name === current;
              const href = atlasHref(collection.name, { view });
              return (
                <li key={collection.name}>
                  <Link
                    href={href}
                    onClick={linkClick(href, collection.name)}
                    aria-current={active ? "page" : undefined}
                    title={
                      collection.size === null
                        ? collection.name
                        : `${collection.name} · ${formatBytes(collection.size)}`
                    }
                    className={cn(
                      "flex flex-col gap-1.5 rounded-lg px-2.5 py-2 transition-colors focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none",
                      active
                        ? "bg-card text-primary shadow-xs ring-1 ring-primary/25"
                        : "text-foreground hover:bg-card/70",
                    )}
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <span className={cn("truncate font-code text-xs", active && "font-semibold")}>
                        {collection.name}
                      </span>
                      <span
                        className={cn(
                          "flex shrink-0 items-center gap-1.5 text-xs tabular-nums",
                          active ? "text-primary" : "text-muted-foreground",
                        )}
                      >
                        {lockReason(collection.name) ? (
                          <Lock aria-label={lockedLabel} className="size-3 opacity-60">
                            <title>{lockedLabel}</title>
                          </Lock>
                        ) : null}
                        {NUMBER.format(collection.count)}
                      </span>
                    </span>
                    <span aria-hidden className="h-1 overflow-hidden rounded-full bg-muted">
                      <span
                        className={cn(
                          "block h-full rounded-full transition-[width] duration-500",
                          active ? "bg-primary" : "bg-primary/35",
                        )}
                        style={{
                          width: `${collection.count === 0 ? 0 : Math.max(2, (collection.count / largest) * 100)}%`,
                        }}
                      />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </div>
  );
};
