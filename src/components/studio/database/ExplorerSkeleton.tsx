import { cn } from "@/lib/shared/cn";

/*
 * What the explorer shows while its data loads (docs/screens/STUDIO_DATABASE_BUSINESS.md §3):
 * a database stack in the centre of the box whose disks lift apart in a wave, with the
 * loading text under it. It fades in after a short pause, so a quick answer never flashes it.
 */

const SHOW_AFTER = { animationDelay: "150ms" };

/** Disk tops, bottom disk first so each one is drawn over the one below. */
const DISKS = [
  { y: 46, delay: "0ms" },
  { y: 34, delay: "140ms" },
  { y: 22, delay: "280ms" },
] as const;
const DISK_HEIGHT = 10;

/** Three stacked disks: the studio's database mark, drawn large. */
const Stack = () => (
  <svg viewBox="0 0 72 72" aria-hidden className="relative size-24 overflow-visible">
    {DISKS.map(({ y, delay }) => (
      <g key={y} className="motion-safe:animate-atlas-lift" style={{ animationDelay: delay }}>
        <path
          d={`M16 ${y} v${DISK_HEIGHT} a20 6 0 0 0 40 0 v-${DISK_HEIGHT}`}
          className="fill-card stroke-primary"
          strokeWidth={1.75}
          strokeLinejoin="round"
        />
        <ellipse cx={36} cy={y} rx={20} ry={6} className="fill-primary/10 stroke-primary" strokeWidth={1.75} />
        <circle cx={47} cy={y + DISK_HEIGHT / 2 + 2} r={1.5} className="fill-primary/70" />
      </g>
    ))}
  </svg>
);

/** The loader, centred in whatever space it's given. */
export const AtlasLoader = ({ label, className }: { label: string; className?: string }) => (
  <div
    role="status"
    className={cn(
      "flex flex-col items-center justify-center gap-4 px-5 py-20 motion-safe:animate-in motion-safe:duration-300 motion-safe:fill-mode-both motion-safe:fade-in",
      className,
    )}
    style={SHOW_AFTER}
  >
    <div className="relative grid place-items-center">
      <span
        aria-hidden
        className="absolute size-36 rounded-full bg-primary/10 blur-2xl motion-safe:animate-atlas-halo"
      />
      <Stack />
    </div>
    <p className="text-sm font-medium text-muted-foreground">{label}</p>
  </div>
);

/** The whole explorer while another collection (or History) opens: its name, then the loader. */
export const ExplorerSkeleton = ({ name, label, code = true }: { name: string; label: string; code?: boolean }) => (
  <div aria-busy className="flex min-h-96 min-w-0 flex-col">
    <div className="border-b border-border px-5 py-4">
      <h2 className={cn("text-base font-semibold", code && "font-code")}>{name}</h2>
    </div>
    <AtlasLoader label={label} className="flex-1" />
  </div>
);
