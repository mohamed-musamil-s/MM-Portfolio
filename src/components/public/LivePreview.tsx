"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { HomeView } from "@/components/home/HomeView";
import { PREVIEW_SECTION_EVENT } from "@/components/home/SiteNav";
import { MaintenanceScreen } from "@/components/maintenance/MaintenanceScreen";
import { NameSplash } from "@/components/splash/NameSplash";
import { markIntroReady } from "@/components/splash/splash-state";
import { homeContentSchema, type HomeContent } from "@/lib/shared/content/home-schema";
import type { SectionVisibility } from "@/lib/shared/content/home-sections";
import { splashContentSchema, type SplashContent } from "@/lib/shared/content/splash-schema";
import { NotFoundScreen } from "@/components/not-found/NotFoundScreen";
import { OfflineScreen } from "@/components/offline/OfflineScreen";
import { maintenanceContentSchema, type MaintenanceContent } from "@/lib/shared/content/maintenance-schema";
import { notFoundContentSchema, type NotFoundContent } from "@/lib/shared/content/not-found-schema";
import { offlineContentSchema, type OfflineContent } from "@/lib/shared/content/offline-schema";
import {
  toPreviewSchema,
  type FromPreviewMessage,
  type PreviewableScreen,
} from "@/lib/shared/content/preview-protocol";
import { sharedContentSchema, type SharedContent } from "@/lib/shared/content/shared-schema";
import { formatDateUtc } from "@/lib/shared/format";
import { PreviewModeContext } from "./preview-mode";

type Rendered =
  | { slug: "maintenance"; content: MaintenanceContent; shared: SharedContent }
  | { slug: "not-found"; content: NotFoundContent; shared: SharedContent }
  | { slug: "offline"; content: OfflineContent; shared: SharedContent }
  | { slug: "home"; content: HomeContent; shared: SharedContent }
  | { slug: "splash"; content: SplashContent; shared: SharedContent };

/** Pause between two plays of the splash preview. */
const SPLASH_REPLAY_MS = 1500;

/** Validates a draft for this screen; null when it doesn't pass (the last valid render stays). */
const parseDraft = (slug: PreviewableScreen, content: unknown, shared: unknown): Rendered | null => {
  const sharedResult = sharedContentSchema.safeParse(shared);
  if (!sharedResult.success) {
    return null;
  }
  if (slug === "maintenance") {
    const result = maintenanceContentSchema.safeParse(content);
    return result.success ? { slug, content: result.data, shared: sharedResult.data } : null;
  }
  if (slug === "home") {
    const result = homeContentSchema.safeParse(content);
    return result.success ? { slug, content: result.data, shared: sharedResult.data } : null;
  }
  if (slug === "splash") {
    const result = splashContentSchema.safeParse(content);
    return result.success ? { slug, content: result.data, shared: sharedResult.data } : null;
  }
  if (slug === "offline") {
    const result = offlineContentSchema.safeParse(content);
    return result.success ? { slug, content: result.data, shared: sharedResult.data } : null;
  }
  const result = notFoundContentSchema.safeParse(content);
  return result.success ? { slug, content: result.data, shared: sharedResult.data } : null;
};

const HIT = "data-cf-hit";
/** After a jump into a pinned section or opening an item, how long the page takes to settle (a stop rolls in, a role opens). */
const SETTLE_MS = 700;
/**
 * Text compared without spaces, case or bold markers: split letters, CSS case changes and
 * `**bold**` in a field (shown as bold, without the stars) still match.
 */
const squash = (text: string) => text.replace(/\s+|\*\*/g, "").toLowerCase();

/**
 * The parts of the page a field lives in: its section (a section may have more than one part, like
 * the hero and its marquee band), or the whole page. Empty when that section isn't shown.
 */
const scopeRoots = (scope: string | null | undefined): Element[] =>
  scope
    ? [...document.querySelectorAll(`[data-cf-section="${CSS.escape(scope)}"]`)]
    : [document.querySelector("main") ?? document.body];

/** A duplicate visual copy (`data-cf-copy`, e.g. a button's rolling label): never a match. */
const isCopy = (element: Element) => element.closest("[data-cf-copy]") !== null;

const isVisible = (element: Element) => {
  const box = element.getBoundingClientRect();
  if (box.width <= 2 || box.height <= 2) return false;
  const style = window.getComputedStyle(element);
  if (style.display === "none") return false;
  // A layer of a pinned section waiting for its turn is hidden only until the preview scrolls to it.
  return style.visibility !== "hidden" || element.closest("[data-cf-at]") !== null;
};

/**
 * Where to scroll so a pinned section shows the element: the section's scroll track carries
 * `data-cf-pin`, and the layer holding the element `data-cf-at`, the share of the track's scroll
 * (0–1) at which that layer is fully shown. Null when the element isn't in a pinned layer.
 */
const pinnedScrollTop = (element: Element): number | null => {
  const layer = element.closest("[data-cf-at]");
  const pin = layer?.closest("[data-cf-pin]");
  if (!layer || !(pin instanceof HTMLElement)) return null;
  const at = Number(layer.getAttribute("data-cf-at"));
  if (!Number.isFinite(at)) return null;
  const travel = Math.max(0, pin.offsetHeight - window.innerHeight);
  return pin.getBoundingClientRect().top + window.scrollY + travel * Math.min(1, Math.max(0, at));
};

/** Visible text of an element, leaving out duplicate visual copies (`data-cf-copy`, e.g. rolling letters). */
const textOf = (element: Element): string => {
  if (!element.querySelector("[data-cf-copy]")) return squash(element.textContent ?? "");
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let text = "";
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.parentElement?.closest("[data-cf-copy]")) text += node.textContent ?? "";
  }
  return squash(text);
};

/** Elements that carry the value in an attribute: a link's address, an image's file, a placeholder or alt text. */
const attributeMatches = (root: Element, raw: string[]): Element[] => {
  const values = raw.map((text) => text.trim()).filter((text) => text.length >= 2);
  if (values.length === 0) return [];
  const sameValue = (value: string | null) => value !== null && values.includes(value.trim());
  const decoded = (value: string) => {
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  };
  return [...root.querySelectorAll("a[href], img, input, textarea, [title]")].filter((element) => {
    if (isCopy(element)) return false;
    if (element instanceof HTMLAnchorElement && sameValue(element.getAttribute("href"))) return true;
    if (element instanceof HTMLImageElement) {
      const source = decoded(element.getAttribute("src") ?? "");
      if (values.some((value) => value.startsWith("/") && source.includes(value))) return true;
      if (sameValue(element.getAttribute("alt"))) return true;
    }
    return sameValue(element.getAttribute("placeholder")) || sameValue(element.getAttribute("title"));
  });
};

/** The nearest visible container of an element that isn't shown right now (a collapsed role, a closed panel). */
const visibleContainer = (element: Element, root: Element): Element | null => {
  for (let parent = element.parentElement; parent && parent !== root; parent = parent.parentElement) {
    if (isVisible(parent)) return parent;
  }
  return null;
};

/** Every element of the section's parts, the parts included. */
const elementsOf = (roots: Element[]): Element[] => roots.flatMap((root) => [root, ...root.querySelectorAll("*")]);

/**
 * Where the value shows inside the section (all its parts at once, so an exact match in one part
 * beats a partial one in another): the smallest elements whose text is exactly it (else contains
 * it), plus elements carrying it in an attribute. When it is in the page but not shown right now,
 * the nearest visible container stands in.
 */
const findMatches = (roots: Element[], raw: string[]): Element[] => {
  const wanted = raw.map(squash).filter((text) => text.length >= 1);
  const contains = (element: Element) => !isCopy(element) && wanted.some((text) => textOf(element).includes(text));
  const smallestAll = elementsOf(roots).filter((element) => contains(element) && ![...element.children].some(contains));
  const smallest = smallestAll.filter(isVisible);
  const exact = smallest.filter((element) => wanted.includes(textOf(element)));
  // A short value ("01", "5+") inside longer text is almost always a different text: don't outline it.
  const partial = wanted.some((text) => text.length >= 4) ? smallest : [];
  const byText = exact.length > 0 ? exact : partial;
  const byAttribute = roots.flatMap((root) => attributeMatches(root, raw)).filter(isVisible);
  const hits = [...new Set([...byText, ...byAttribute])];
  if (hits.length > 0) return hits;
  // Same rule for text that isn't shown right now: short values only where they stand alone.
  const sources = smallestAll.filter(
    (element) => wanted.includes(textOf(element)) || wanted.some((text) => text.length >= 4),
  );
  const standIns = sources
    .map((element) => {
      const root = roots.find((part) => part.contains(element));
      return root ? visibleContainer(element, root) : null;
    })
    .filter((element) => element !== null);
  return [...new Set(standIns)];
};

const area = (element: Element) => {
  const box = element.getBoundingClientRect();
  return box.width * box.height;
};

/**
 * The one visible element showing the item's most distinctive value (its longest): exactly that
 * text, or for a long value (6+ characters) the smallest element containing it.
 */
const distinctive = (elements: Element[], marks: string[]): Element | null => {
  for (const mark of [...marks].sort((a, b) => b.length - a.length)) {
    const exact = elements.filter((element) => textOf(element) === mark && isVisible(element));
    const holders =
      exact.length > 0 || mark.length < 6
        ? exact
        : elements.filter(
            (element) =>
              textOf(element).includes(mark) &&
              ![...element.children].some((child) => textOf(child).includes(mark)) &&
              isVisible(element),
          );
    if (holders.length === 1) return holders[0] ?? null;
  }
  return null;
};

const marksOf = (item: string[]) => [...new Set(item.map(squash).filter((text) => text.length >= 3))];

/** The smallest visible element holding two or more of the item's values, if it is one place and not most of the section. */
const holdingMost = (root: Element, elements: Element[], marks: string[]): Element | null => {
  const counts = new Map(
    elements.map((element) => [element, marks.filter((mark) => textOf(element).includes(mark)).length]),
  );
  const best = Math.max(...counts.values());
  if (best < 2) return null;
  const deepest = elements.filter(
    (element) =>
      counts.get(element) === best &&
      ![...element.children].some((child) => counts.get(child) === best) &&
      isVisible(element),
  );
  const container = deepest.length === 1 ? (deepest[0] ?? null) : null;
  return container && area(container) < area(root) * 0.4 ? container : null;
};

/**
 * The list item a field belongs to, on the page (a project card, a role row): the smallest element
 * holding most of the item's other values, nearest item first; failing that, the item's most
 * distinctive value. Null when no item is recognisable.
 */
const itemContainer = (root: Element, context: string[][]): Element | null => {
  const elements = [root, ...root.querySelectorAll("*")];
  for (const item of context) {
    const found = holdingMost(root, elements, marksOf(item));
    if (found) return found;
  }
  for (const item of context) {
    const found = distinctive(elements, marksOf(item));
    // One value stands for the item: show its small wrapper (a stat's label and number together).
    if (found) return snugParent(found, root);
  }
  return null;
};

/** The element's parent when it adds little around it (and isn't the section), else the element. */
const snugParent = (element: Element, root: Element): Element => {
  const parent = element.parentElement;
  return parent && parent !== root && textOf(parent).length <= textOf(element).length * 2 + 40 && isVisible(parent)
    ? parent
    : element;
};

/** Whether `hit` sits in a sibling of the item: an element of the same kind next to it (another role row). */
const inPeerItem = (hit: Element, container: Element): boolean => {
  let branch: Element = container;
  while (branch.parentElement && !branch.parentElement.contains(hit)) branch = branch.parentElement;
  const common = branch.parentElement;
  if (!common) return false;
  let other: Element = hit;
  while (other.parentElement && other.parentElement !== common) other = other.parentElement;
  return (
    other !== branch && other.tagName === branch.tagName && other.getAttribute("class") === branch.getAttribute("class")
  );
};

/** How far a container may widen to take in the field's own text: a little, not into the next item. */
const widenToHits = (container: Element, root: Element, hits: Element[]): Element | null => {
  const limit = textOf(container).length * 2 + 80;
  for (let parent = container.parentElement; parent && parent !== root; parent = parent.parentElement) {
    if (textOf(parent).length > limit) return null;
    if (hits.some((hit) => parent.contains(hit))) return parent;
  }
  return null;
};

/**
 * The field's matches, kept to its own list item when it sits in one: repeated values (two
 * projects with the same period) resolve to the right copy, and when the field isn't shown right
 * now (a collapsed role) the item itself is outlined.
 */
const locate = (roots: Element[], texts: string[], context: string[][]): Element[] => {
  const hits = findMatches(roots, texts);
  const container = roots.map((part) => itemContainer(part, context)).find((found) => found !== null) ?? null;
  const root = container ? roots.find((part) => part.contains(container)) : undefined;
  if (!container || !root) return hits;
  const inside = hits.filter((hit) => container.contains(hit));
  if (inside.length > 0) return inside;
  // The item may print the value inside longer text (an award's org beside its year) while other items
  // print it alone, so their exact matches won above: look inside the item on its own.
  const local = findMatches([container], texts);
  if (local.length > 0) return local;
  // The item holds the value but doesn't show it right now (a road stop's org, read out only while
  // that stop is in focus): the item stands in, rather than the same words elsewhere in the section.
  const wanted = texts.map(squash).filter((text) => text.length >= 1);
  if (wanted.some((text) => textOf(container).includes(text))) return [container];
  const wider = widenToHits(container, root, hits);
  if (wider) return hits.filter((hit) => wider.contains(hit));
  // One match elsewhere in the section (a skill chip away from its group's text) counts, unless it
  // belongs to another item of the same list; several are ambiguous, so the item itself is outlined.
  const own = hits.filter((hit) => !inPeerItem(hit, container));
  return own.length === 1 ? own : [container];
};

/**
 * Outlines where the focused field's text appears, inside its section, and, for a newly focused
 * field, brings the first match into view. Generic on purpose: screens only mark their sections
 * (`data-cf-section`) and, when pinned, where each layer shows (`data-cf-pin`, `data-cf-at`).
 * `jumped`: the page scrolled into a pinned section or opened an item, and is still settling.
 */
const highlight = (
  texts: string[],
  scope: string | null | undefined,
  context: string[][],
  reveal: boolean,
): { matches: number; jumped: boolean } => {
  document.querySelectorAll(`[${HIT}]`).forEach((element) => element.removeAttribute(HIT));
  const roots = scopeRoots(scope);
  if (texts.every((text) => text.trim() === "") || roots.length === 0) {
    return { matches: 0, jumped: false };
  }
  const hits = locate(roots, texts, context);
  hits.forEach((element) => element.setAttribute(HIT, ""));
  const first = hits[0];
  const pinned = first ? pinnedScrollTop(first) : null;
  // A collapsed item (a role's strip) carries `data-cf-open`: open it, so the field itself shows.
  const opener = reveal ? first?.closest("[data-cf-open]") : null;
  if (opener instanceof HTMLElement) opener.click();
  if (reveal && first) {
    if (pinned !== null) {
      // On screen is not enough in a pinned section: the layer may not have come in yet. Go to where it shows.
      window.scrollTo({ top: pinned, behavior: "instant" });
    } else if (scope === "nav") {
      // The navbar is fixed and hides while scrolling down: go to the top, where it shows.
      window.scrollTo({ top: 0, behavior: "instant" });
    } else if (scope === "footer") {
      // The footer sits behind the page and is uncovered at the very end.
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
    } else {
      const box = first.getBoundingClientRect();
      if (box.top < 0 || box.bottom > window.innerHeight) {
        window.scrollTo({ top: Math.max(0, box.top + window.scrollY - window.innerHeight / 3), behavior: "instant" });
      }
    }
  }
  return { matches: hits.length, jumped: reveal && (pinned !== null || opener instanceof HTMLElement) };
};

/** Scrolls the home preview to a section: its anchor, the very end for the footer, or the top for the navbar, hero and page details. */
const showSection = (section: string | null) => {
  // Lets screens react to the section being edited (the navbar opens its index for "nav").
  window.dispatchEvent(new CustomEvent(PREVIEW_SECTION_EVENT, { detail: section }));
  if (section === "footer") {
    // The footer is a curtain fixed behind the page (its box is not a page position): it shows at the very end.
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
    return;
  }
  const target = section && !["nav", "hero", "meta"].includes(section) ? document.getElementById(section) : null;
  if (target) {
    window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY, behavior: "instant" });
  } else {
    window.scrollTo({ top: 0, behavior: "instant" });
  }
};

/** The splash on a loop: it plays, waits a moment, and plays again. */
const SplashLoop = ({ content }: { content: SplashContent }) => {
  const [take, setTake] = useState(0);
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
    if (playing) return;
    const timer = window.setTimeout(() => {
      setTake((value) => value + 1);
      setPlaying(true);
    }, SPLASH_REPLAY_MS);
    return () => window.clearTimeout(timer);
  }, [playing]);
  return playing ? (
    <NameSplash key={take} content={content} onExitStart={() => undefined} onFinished={() => setPlaying(false)} />
  ) : (
    <div className="grid min-h-svh place-items-center bg-paper" />
  );
};

const reply = (message: FromPreviewMessage) => window.parent.postMessage(message, window.location.origin);

/**
 * The page inside Content Forge's preview frame: the real public screen,
 * re-rendered with the editor's drafts as they arrive, in preview mode (no
 * redirects, no polling), with the focused field's text outlined.
 */
export const LivePreview = ({
  slug,
  initialContent,
  initialShared,
  visible,
}: {
  slug: PreviewableScreen;
  initialContent: unknown;
  initialShared: unknown;
  /** Which home sections show (Launchpad), so the preview matches the live page. */
  visible: SectionVisibility;
}) => {
  const [rendered, setRendered] = useState(() => parseDraft(slug, initialContent, initialShared));
  const [valid, setValid] = useState(true);
  const [focus, setFocus] = useState<{ texts: string[]; scope: string | null; context: string[][] }>({
    texts: [],
    scope: null,
    context: [],
  });

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== window.parent) {
        return;
      }
      const message = toPreviewSchema.safeParse(event.data);
      if (!message.success) {
        return;
      }
      if (message.data.type === "hello") {
        reply({ source: "content-forge-preview", type: "ready" });
        return;
      }
      if (message.data.type === "focus") {
        setFocus({
          texts: message.data.texts,
          scope: message.data.scope ?? null,
          context: message.data.context ?? [],
        });
        return;
      }
      if (message.data.type === "section") {
        showSection(message.data.section);
        return;
      }
      const next = parseDraft(slug, message.data.content, message.data.shared);
      setValid(next !== null);
      if (next) {
        setRendered(next);
      }
    };
    window.addEventListener("message", onMessage);
    // No splash plays in the preview frame, so the home page's entrances can start at once.
    markIntroReady();
    reply({ source: "content-forge-preview", type: "ready" });
    return () => window.removeEventListener("message", onMessage);
  }, [slug]);

  // A new focus scrolls to the field; re-renders while typing only re-outline it.
  const focusKey = JSON.stringify(focus);
  const revealed = useRef<string | null>(null);
  useLayoutEffect(() => {
    const { matches, jumped } = highlight(focus.texts, focus.scope, focus.context, revealed.current !== focusKey);
    revealed.current = focusKey;
    reply({ source: "content-forge-preview", type: "status", valid, matches });
    if (!jumped) return;
    // Some text shows only once the page settles (a stop on the road, an opened role): outline again then.
    const timer = window.setTimeout(() => {
      const settled = highlight(focus.texts, focus.scope, focus.context, false);
      reply({ source: "content-forge-preview", type: "status", valid, matches: settled.matches });
    }, SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [focus, focusKey, rendered, valid]);

  if (!rendered) {
    return null;
  }
  return (
    <PreviewModeContext value>
      <style>{`[${HIT}]{outline:2px solid #2563eb!important;outline-offset:6px;border-radius:3px;background-color:rgb(37 99 235 / 0.08)}`}</style>
      {rendered.slug === "home" ? (
        <HomeView home={rendered.content} visible={visible} />
      ) : rendered.slug === "splash" ? (
        <SplashLoop content={rendered.content} />
      ) : rendered.slug === "maintenance" ? (
        <MaintenanceScreen
          content={rendered.content}
          shared={rendered.shared}
          windowStartText={formatDateUtc(rendered.content.timeline.windowStart)}
          targetText={formatDateUtc(rendered.content.timeline.targetAt)}
        />
      ) : rendered.slug === "offline" ? (
        <OfflineScreen content={rendered.content} shared={rendered.shared} />
      ) : (
        <NotFoundScreen content={rendered.content} shared={rendered.shared} />
      )}
    </PreviewModeContext>
  );
};
