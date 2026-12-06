import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HomeView } from "@/components/home/HomeView";
import { DeferredAssistant } from "@/components/public/assistant/DeferredAssistant";
import { ReplaceRoute } from "@/components/public/ReplaceRoute";
import { getScreenContent } from "@/lib/server/content/screens";
import { isMaintenanceEnabled } from "@/lib/server/settings/maintenance-flag";
import { getSectionVisibility } from "@/lib/server/settings/section-visibility";
import { answerableSuggestions } from "@/lib/shared/assistant/engine";
import { ROUTES } from "@/lib/shared/routes";

// Content and the maintenance flag change at any time from the studio.
export const dynamic = "force-dynamic";

/** Missing or invalid home content: the 404 screen (already logged), as before the home existed. */
const readHome = () => getScreenContent("home").catch(() => null);
/** The chat bot is optional: missing or invalid content just leaves it off. */
const readAssistant = () => getScreenContent("assistant").catch(() => null);

export async function generateMetadata(): Promise<Metadata> {
  const home = await readHome();
  return home ? { title: { absolute: home.meta.title }, description: home.meta.description } : {};
}

/**
 * Home (`/`, docs/screens/HOME_BUSINESS.md). The name splash plays over it on
 * every visit (public layout). While maintenance mode is on, the page moves on
 * to `/maintenance` underneath the splash instead. The chat bot floats over
 * it (docs/components/ASSISTANT_BUSINESS.md).
 */
export default async function HomePage() {
  if (await isMaintenanceEnabled()) {
    return (
      <main>
        <ReplaceRoute href={ROUTES.maintenance} />
      </main>
    );
  }
  const [home, { visible }, assistant] = await Promise.all([readHome(), getSectionVisibility(), readAssistant()]);
  if (!home) {
    notFound();
  }
  return (
    <>
      <HomeView home={home} visible={visible} />
      {assistant?.enabled ? (
        <DeferredAssistant
          copy={{ ...assistant, suggestions: answerableSuggestions({ home, visible, assistant }) }}
          owner={home.nav.name}
        />
      ) : null}
    </>
  );
}
