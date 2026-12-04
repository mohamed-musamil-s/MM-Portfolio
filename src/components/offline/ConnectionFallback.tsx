import { ROUTES } from "@/lib/shared/routes";

/** Set on <html> by <ConnectionProvider> once React runs; the fallback then stands down. */
export const CONNECTION_LIVE_ATTRIBUTE = "data-connection-live";

const FIRST_CHECK_MS = 3000;
const RETRY_MS = 10000;

/**
 * The offline page without React (docs/screens/OFFLINE_BUSINESS.md §2). The saved copy may
 * never hydrate (in dev, React waits for the live-reload connection, which is down offline),
 * so this plain script keeps the page's promise: it checks the connection, on the `online`
 * event and on TRY AGAIN, and reloads the address the visitor asked for once the site answers.
 * Server HTML only; it does nothing while <ConnectionProvider> is running.
 */
const script = `(() => {
  const root = document.documentElement;
  const live = () => root.hasAttribute(${JSON.stringify(CONNECTION_LIVE_ATTRIBUTE)});
  let timer;
  const check = () => {
    clearTimeout(timer);
    if (live()) return;
    fetch(${JSON.stringify(ROUTES.api.ping)}, { method: "HEAD", cache: "no-store" }).then(
      () => {
        if (live()) return;
        if (location.pathname === ${JSON.stringify(ROUTES.offline)}) location.replace(${JSON.stringify(ROUTES.home)});
        else location.reload();
      },
      () => { timer = setTimeout(check, ${RETRY_MS}); },
    );
  };
  addEventListener("online", check);
  document.addEventListener("click", (event) => {
    if (event.target instanceof Element && event.target.closest("[data-try-again]")) check();
  });
  timer = setTimeout(check, ${FIRST_CHECK_MS});
})();`;

export const ConnectionFallback = () => <script dangerouslySetInnerHTML={{ __html: script }} />;
