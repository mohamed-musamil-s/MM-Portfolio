import { DatabaseZap, PencilLine, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/studio/ui/button";
import { cn } from "@/lib/shared/cn";
import { atlasHref, type AtlasView } from "@/lib/shared/database/query";
import { formatBytes, type CollectionPage, type DatabaseOverview } from "@/lib/shared/database/view";
import type { StudioShellContent } from "@/lib/shared/content/studio-shell-schema";
import type { HistoryPage } from "@/lib/shared/database/history";
import { AtlasNavigationProvider, ExplorerSlot, HISTORY_SLOT } from "./AtlasNavigation";
import { CollectionExplorer } from "./CollectionExplorer";
import { CollectionList } from "./CollectionList";
import { HistoryExplorer, HistoryRailLink } from "./HistoryExplorer";

/*
 * Data Atlas, the read-only database viewer (docs/screens/STUDIO_DATABASE_BUSINESS.md):
 * the status strip, then one workbench panel with the collections rail and the explorer.
 */

type Copy = StudioShellContent["database"];
type Connected = Extract<DatabaseOverview, { ok: true }>;

const ENTER =
  "animate-in fill-mode-both duration-500 ease-out fade-in slide-in-from-bottom-2 motion-reduce:animate-none";
const delay = (ms: number) => ({ animationDelay: `${ms}ms` });
const NUMBER = new Intl.NumberFormat("en");

const Stat = ({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) => (
  <div className={cn("flex min-w-0 items-baseline gap-2", wide && "max-w-full sm:max-w-80")}>
    <dt className="shrink-0 text-muted-foreground">{label}</dt>
    <dd className="truncate font-code font-medium text-foreground" title={value}>
      {value}
    </dd>
  </div>
);

const StatusStrip = ({ overview, copy }: { overview: Connected; copy: Copy["connection"] }) => (
  <section
    aria-label={copy.title}
    className={cn(
      "flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl border border-border bg-card px-5 py-3 text-xs shadow-xs",
      ENTER,
    )}
    style={delay(80)}
  >
    <span className="flex items-center gap-2 font-semibold text-success">
      <span aria-hidden className="relative flex size-2">
        <span className="absolute inset-0 rounded-full bg-success/60 motion-safe:animate-ping" />
        <span className="relative size-2 rounded-full bg-success" />
      </span>
      {copy.connected}
    </span>
    <dl className="flex min-w-0 flex-1 flex-wrap items-center gap-x-6 gap-y-2">
      <Stat label={copy.cluster} value={overview.host} wide />
      <Stat label={copy.database} value={overview.database} />
      <Stat label={copy.server} value={overview.version ? `MongoDB ${overview.version}` : "—"} />
      <Stat label={copy.latency} value={`${overview.pingMs} ms`} />
      <Stat label={copy.collections} value={NUMBER.format(overview.collections.length)} />
      <Stat label={copy.documents} value={NUMBER.format(overview.documents)} />
      {overview.dataSize === null ? null : <Stat label={copy.storage} value={formatBytes(overview.dataSize)} />}
    </dl>
  </section>
);

const Panel = ({ children, className, order = 0 }: { children: ReactNode; className?: string; order?: number }) => (
  <section
    className={cn("rounded-2xl border border-border bg-card shadow-xs", ENTER, className)}
    style={delay(80 + order * 60)}
  >
    {children}
  </section>
);

const QueryFailed = ({ selected, view, copy }: { selected: string; view: AtlasView; copy: Copy }) => (
  <div className="flex flex-col items-start gap-3 p-6">
    <span className="flex items-center gap-2 text-sm font-semibold">
      <TriangleAlert aria-hidden className="size-4 text-warning" />
      <span className="font-code">{selected}</span>
    </span>
    <p className="text-sm text-muted-foreground">{copy.errors.query}</p>
    <Link href={atlasHref(selected, { view })} className={buttonVariants({ variant: "outline", size: "sm" })}>
      {copy.explore.clear}
    </Link>
  </div>
);

export const DataAtlas = ({
  overview,
  page,
  history,
  failed,
  selected,
  view,
  copy,
  title,
  description,
}: {
  overview: DatabaseOverview;
  page: CollectionPage | null;
  /** The History view (§5a), shown instead of a collection. */
  history: HistoryPage | null;
  failed: boolean;
  selected: string | null;
  view: AtlasView;
  copy: Copy;
  title: string;
  description: string;
}) => (
  <div className="mx-auto flex w-full max-w-7xl flex-col gap-5">
    <header className={cn("flex flex-wrap items-end justify-between gap-4", ENTER)}>
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>
      </div>
      <span className="flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
        <PencilLine aria-hidden className="size-3.5" />
        {copy.badge}
      </span>
    </header>

    {overview.ok ? (
      <>
        <StatusStrip overview={overview} copy={copy.connection} />
        <AtlasNavigationProvider>
          <Panel order={1} className="grid items-stretch overflow-hidden lg:grid-cols-[16rem_minmax(0,1fr)]">
            <aside className="flex flex-col gap-3 border-b border-border bg-muted/30 p-4 lg:border-r lg:border-b-0">
              <HistoryRailLink active={history !== null} copy={copy.history} />
              <h2 className="px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {copy.collections.title}
              </h2>
              <CollectionList
                collections={overview.collections}
                selected={selected}
                view={view}
                copy={copy.collections}
                lockedLabel={copy.edit.locked}
              />
            </aside>
            <ExplorerSlot
              shown={history ? HISTORY_SLOT : (page?.name ?? (failed ? selected : null))}
              loadingLabel={copy.explore.loading}
              historyTitle={copy.history.title}
            >
              {history ? (
                <HistoryExplorer page={history} copy={copy} />
              ) : page ? (
                <CollectionExplorer key={page.name} page={page} copy={copy} />
              ) : failed && selected ? (
                <QueryFailed selected={selected} view={view} copy={copy} />
              ) : null}
            </ExplorerSlot>
          </Panel>
        </AtlasNavigationProvider>
      </>
    ) : (
      <Panel className="flex items-start gap-3 p-5">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-destructive/10 text-destructive">
          <DatabaseZap aria-hidden className="size-5" />
        </span>
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-semibold">{copy.connection.failed}</h2>
          <p className="text-sm text-muted-foreground">{copy.errors.connection}</p>
        </div>
      </Panel>
    )}
  </div>
);
