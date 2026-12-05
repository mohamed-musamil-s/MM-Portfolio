"use client";

import dynamic from "next/dynamic";
import { usePageIdle } from "@/hooks/usePageIdle";
import type { AssistantContent } from "@/lib/shared/content/assistant-schema";

/** The widget, its bot face and its chat code come in their own chunk, fetched only when it mounts. */
const AssistantWidget = dynamic(() => import("./AssistantWidget").then((module) => module.AssistantWidget), {
  ssr: false,
});

/**
 * The chat bot (docs/components/ASSISTANT_BUSINESS.md), mounted once the page has
 * loaded and gone idle, so its code never delays the first paint. On the home page
 * the name splash covers its corner until then.
 */
export const DeferredAssistant = ({ copy, owner }: { copy: AssistantContent; owner: string }) =>
  usePageIdle() ? <AssistantWidget copy={copy} owner={owner} /> : null;
