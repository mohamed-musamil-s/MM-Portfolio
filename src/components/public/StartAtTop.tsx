"use client";

import { useEffect } from "react";

/**
 * Every visit to a public page starts at the very top, refresh included: the browser's scroll
 * restoration is switched off and any `#section` in the address is dropped, so neither can pull the
 * page down before the splash and the hero have played. Rendered inside the motion provider, so it
 * runs before Lenis starts and Lenis begins at 0 too.
 */
export const StartAtTop = () => {
  useEffect(() => {
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }
    if (window.location.hash) {
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    }
    const toTop = () => window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    toTop();
    // The browser may still restore or jump once loading finishes: settle at the top after that as well.
    const frame = window.requestAnimationFrame(toTop);
    window.addEventListener("load", toTop, { once: true });
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("load", toTop);
    };
  }, []);
  return null;
};
