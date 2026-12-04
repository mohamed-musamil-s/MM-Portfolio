import type { Metadata } from "next";
import { ConnectionFallback } from "@/components/offline/ConnectionFallback";
import { OfflineScreen } from "@/components/offline/OfflineScreen";
import { getScreenContent } from "@/lib/server/content/screens";

// Content is edited in the database; the service worker refreshes its saved copy once per session.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { meta } = await getScreenContent("offline");
  return { title: meta.title, description: meta.description, robots: { index: false, follow: false } };
}

/** No internet (docs/screens/OFFLINE_BUSINESS.md). */
export default async function OfflinePage() {
  const [content, shared] = await Promise.all([getScreenContent("offline"), getScreenContent("shared")]);
  return (
    <>
      <OfflineScreen content={content} shared={shared} />
      <ConnectionFallback />
    </>
  );
}
