import { Monogram } from "@/components/brand/Monogram";
import { CssInkReveal } from "@/components/motion/CssInkReveal";
import { withSignalStop } from "@/components/public/signal-stop";
import type { OfflineContent } from "@/lib/shared/content/offline-schema";
import type { SharedContent } from "@/lib/shared/content/shared-schema";
import { ConnectionProvider } from "./ConnectionProvider";
import { ConnectionDrawing, ConnectionFooter, ConnectionStatus, TryAgain } from "./OfflineParts";

/**
 * No internet (docs/screens/OFFLINE_BUSINESS.md): one viewport, no scrolling.
 *
 *   header   animated monogram · live connection status
 *   middle   kicker, heading, body, TRY AGAIN + hint, quick checks | the unplugged cable
 *   footer   last checked · next check (orange line) · note
 *
 * The service worker keeps a saved copy of this page and serves it whenever a page
 * can't load. That copy may never hydrate (no network, and in dev no live-reload
 * connection), so every entrance here is CSS: the server HTML is the finished page.
 * Every string comes from `content` (MongoDB).
 */
export const OfflineScreen = ({ content, shared }: { content: OfflineContent; shared: SharedContent }) => (
  <ConnectionProvider>
    <main className="relative isolate grid h-svh grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden px-6 sm:px-10 lg:px-16">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute inset-0 bg-[linear-gradient(to_right,var(--border-ink)_1px,transparent_1px)] bg-size-[calc(100%/12)_100%] opacity-[0.045]" />
        <div className="absolute -top-[25vmax] -left-[20vmax] size-[60vmax] rounded-full bg-signal opacity-[0.08] blur-3xl" />
      </div>

      <header className="flex items-center justify-between py-6 lg:py-10 [@media(max-height:820px)]:lg:py-6">
        {/* The logo's own text; it is the brand mark, not page copy. Static: it must show without JavaScript. */}
        <Monogram label="MM." className="h-8 w-auto motion-safe:animate-rise-in sm:h-10" />
        <ConnectionStatus labels={content.status} announce={content.announce.online} />
      </header>

      <div className="grid min-h-0 content-center gap-6 lg:grid-cols-12 lg:items-center lg:gap-12">
        <ConnectionDrawing
          code={content.illustration.code}
          className="mx-auto w-full max-w-64 lg:order-2 lg:col-span-5 lg:col-start-8 lg:max-w-none max-lg:[@media(max-height:720px)]:max-w-44"
        />

        <div className="flex flex-col gap-5 lg:order-1 lg:col-span-6 lg:gap-7 [@media(max-height:820px)]:lg:gap-5">
          <CssInkReveal className="font-technical text-micro text-graphite uppercase" delay={0.1}>
            {content.kicker}
          </CssInkReveal>
          <CssInkReveal
            as="h1"
            lines={[withSignalStop(content.heading)]}
            delay={0.2}
            className="text-h2 font-extrabold uppercase sm:text-h1 [@media(max-height:820px)]:lg:text-h2"
            lineClassName="pb-[0.04em]"
          />
          <CssInkReveal
            as="p"
            className="max-w-[44ch] text-lead text-graphite max-lg:[@media(max-height:720px)]:hidden"
            delay={0.35}
          >
            {content.body}
          </CssInkReveal>
          <TryAgain labels={content.action} hint={content.hint} revealDelay={0.5} />

          {/* Quick checks: a numbered row between hairlines (desktop and tall tablets). */}
          <CssInkReveal className="hidden md:[@media(min-height:760px)]:block" delay={0.65}>
            <div className="flex flex-col gap-3">
              <span className="font-technical text-micro text-graphite uppercase">{content.tips.label}</span>
              <ol className="grid grid-cols-3 border-t border-ink/15">
                {content.tips.items.map((tip, index) => (
                  <li
                    key={tip}
                    className="flex flex-col gap-1.5 border-ink/15 pt-3 pr-4 not-first:border-l not-first:pl-4"
                  >
                    <span className="font-technical text-micro text-graphite tabular-nums">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="text-label leading-snug">{tip}</span>
                  </li>
                ))}
              </ol>
            </div>
          </CssInkReveal>
        </div>
      </div>

      <ConnectionFooter labels={content.footer} note={shared.footer.note} />
    </main>
  </ConnectionProvider>
);
