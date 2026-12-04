import { z } from "zod";

/**
 * Content model for the offline screen and the in-page offline notice
 * (docs/screens/OFFLINE_BUSINESS.md §3).
 */

const text = (max: number) => z.string().trim().min(1).max(max);

export const offlineContentSchema = z.object({
  meta: z.object({ title: text(70), description: text(160) }),
  /** Header status beside the dot. */
  status: z.object({ offline: text(32), checking: text(32), online: text(32) }),
  kicker: text(40),
  heading: text(40),
  body: text(200),
  /** The TRY AGAIN status pill. */
  action: z.object({ idle: text(24), loading: text(24), success: text(24) }),
  hint: text(120),
  tips: z.object({ label: text(32), items: z.array(text(48)).min(1).max(4) }),
  illustration: z.object({ code: text(32) }),
  footer: z.object({ lastChecked: text(24), nextCheck: text(24) }),
  /** Read out when the connection returns, before the page reloads. */
  announce: z.object({ online: text(120) }),
  /** The small notice on public pages when the connection drops mid-visit. */
  notice: z.object({
    offline: z.object({ title: text(32), body: text(120) }),
    online: z.object({ title: text(32) }),
  }),
});

export type OfflineContent = z.infer<typeof offlineContentSchema>;
