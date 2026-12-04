"use client";

import { useRouter } from "next/navigation";
import { createContext, use, useState, useTransition, type MouseEvent, type ReactNode } from "react";
import { ExplorerSkeleton } from "./ExplorerSkeleton";

/*
 * One navigation state for the whole workbench (docs/screens/STUDIO_DATABASE_BUSINESS.md §3):
 * the rail, the toolbar and the pager all go through it, so the explorer knows when its
 * data is loading and which collection is on the way.
 */

type AtlasNavigation = {
  /** A collection, search, filter, sort or page is loading. */
  pending: boolean;
  /** The collection being opened, while it loads; null for changes within the shown one. */
  opening: string | null;
  navigate: (href: string, collection?: string) => void;
  /** For a link: plain clicks navigate here; new-tab clicks keep the browser's behaviour. */
  linkClick: (href: string, collection?: string) => (event: MouseEvent<HTMLAnchorElement>) => void;
};

/** What `opening` holds while History loads; `$` can't be in a collection name. */
export const HISTORY_SLOT = "$history";

const AtlasNavigationContext = createContext<AtlasNavigation | null>(null);

export const useAtlasNavigation = (): AtlasNavigation => {
  const navigation = use(AtlasNavigationContext);
  if (!navigation) {
    throw new Error("useAtlasNavigation must be used inside <AtlasNavigationProvider>");
  }
  return navigation;
};

const opensElsewhere = (event: MouseEvent) =>
  event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;

export const AtlasNavigationProvider = ({ children }: { children: ReactNode }) => {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [target, setTarget] = useState<string | null>(null);

  const navigate = (href: string, collection?: string) => {
    setTarget(collection ?? null);
    startTransition(() => router.push(href, { scroll: false }));
  };

  const linkClick = (href: string, collection?: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (opensElsewhere(event)) {
      return;
    }
    event.preventDefault();
    navigate(href, collection);
  };

  return (
    <AtlasNavigationContext value={{ pending, opening: pending ? target : null, navigate, linkClick }}>
      {children}
    </AtlasNavigationContext>
  );
};

/** The right box: the shown collection or History, or a placeholder while another one opens. */
export const ExplorerSlot = ({
  shown,
  loadingLabel,
  historyTitle,
  children,
}: {
  /** A collection name, HISTORY_SLOT, or null. */
  shown: string | null;
  loadingLabel: string;
  historyTitle: string;
  children: ReactNode;
}) => {
  const { opening } = useAtlasNavigation();
  if (!opening || opening === shown) {
    return children;
  }
  return opening === HISTORY_SLOT ? (
    <ExplorerSkeleton name={historyTitle} label={loadingLabel} code={false} />
  ) : (
    <ExplorerSkeleton name={opening} label={loadingLabel} />
  );
};
