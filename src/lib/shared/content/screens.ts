import type { z } from "zod";
import { assistantContentSchema, type AssistantContent } from "./assistant-schema";
import { downloadsContentSchema, type DownloadsContent } from "./downloads-schema";
import { homeContentSchema, type HomeContent } from "./home-schema";
import { maintenanceContentSchema, type MaintenanceContent } from "./maintenance-schema";
import { notFoundContentSchema, type NotFoundContent } from "./not-found-schema";
import { offlineContentSchema, type OfflineContent } from "./offline-schema";
import { sharedContentSchema, type SharedContent } from "./shared-schema";
import { splashContentSchema, type SplashContent } from "./splash-schema";
import { studioLoginContentSchema, type StudioLoginContent } from "./studio-login-schema";
import { studioShellContentSchema, type StudioShellContent } from "./studio-shell-schema";

/** Content type of every database-managed screen, by slug (`site_screens._id`). */
type ScreenContentMap = {
  shared: SharedContent;
  home: HomeContent;
  assistant: AssistantContent;
  splash: SplashContent;
  maintenance: MaintenanceContent;
  "not-found": NotFoundContent;
  offline: OfflineContent;
  downloads: DownloadsContent;
  "studio-login": StudioLoginContent;
  "studio-shell": StudioShellContent;
};

export type ScreenSlug = keyof ScreenContentMap;

export type ScreenContent<S extends ScreenSlug> = ScreenContentMap[S];

/**
 * Registry of database-managed screens. Adding a configurable screen means
 * adding its schema here (and its type above); the reader, the admin API and
 * the seed pick it up. The mapped type keeps `SCREEN_SCHEMAS[slug]` precise
 * for a generic slug.
 */
export const SCREEN_SCHEMAS: { [S in ScreenSlug]: z.ZodType<ScreenContentMap[S]> } = {
  shared: sharedContentSchema,
  home: homeContentSchema,
  assistant: assistantContentSchema,
  splash: splashContentSchema,
  maintenance: maintenanceContentSchema,
  "not-found": notFoundContentSchema,
  offline: offlineContentSchema,
  downloads: downloadsContentSchema,
  "studio-login": studioLoginContentSchema,
  "studio-shell": studioShellContentSchema,
};

/**
 * Screens of the public portfolio site: the only ones Content Forge edits.
 * Studio screens (login, shell) stay in the database but are not listed there.
 * `assistant` is the portfolio chat bot (docs/components/ASSISTANT_BUSINESS.md); `offline` is the
 * no-internet page and notice (docs/screens/OFFLINE_BUSINESS.md); `downloads` lists the files served from
 * /api/download (docs/features/DOWNLOADS.md).
 */
export const PORTFOLIO_SCREENS = [
  "shared",
  "splash",
  "home",
  "assistant",
  "maintenance",
  "not-found",
  "offline",
  "downloads",
] as const satisfies readonly ScreenSlug[];

export const isScreenSlug = (value: string): value is ScreenSlug => Object.hasOwn(SCREEN_SCHEMAS, value);
