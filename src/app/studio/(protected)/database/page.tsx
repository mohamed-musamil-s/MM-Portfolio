import type { Metadata } from "next";
import { DataAtlas } from "@/components/studio/database/DataAtlas";
import { requireSession } from "@/lib/server/auth/guard";
import { getScreenContent } from "@/lib/server/content/screens";
import { getCollectionPage, getDatabaseOverview } from "@/lib/server/database/explorer";
import { getHistoryPage } from "@/lib/server/database/history";
import { isHistoryTab, parseHistoryQuery } from "@/lib/shared/database/history";
import { parseAtlasQuery } from "@/lib/shared/database/query";
import { ROUTES } from "@/lib/shared/routes";

// Live data on every request.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { modules } = await getScreenContent("studio-shell");
  return { title: modules.database.title };
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Data Atlas: the database viewer and editor, with History (docs/screens/STUDIO_DATABASE_BUSINESS.md). */
export default async function StudioDatabasePage({ searchParams }: PageProps<"/studio/database">) {
  await requireSession(ROUTES.studio.database);
  const params = await searchParams;
  const [shell, overview] = await Promise.all([getScreenContent("studio-shell"), getDatabaseOverview()]);

  // History (§5a) takes the right box instead of a collection.
  const history = overview.ok && isHistoryTab(params) ? await getHistoryPage(parseHistoryQuery(params)) : null;
  const names = overview.ok ? overview.collections.map((collection) => collection.name) : [];
  const requested = first(params.c);
  const selected = history ? null : requested && names.includes(requested) ? requested : (names[0] ?? null);
  // Search, filters and sort belong to the collection they were set on.
  const query = parseAtlasQuery(requested === selected ? params : {});
  const result = selected ? await getCollectionPage(selected, query) : null;

  return (
    <DataAtlas
      overview={overview}
      page={result?.ok ? result.page : null}
      history={history}
      failed={result?.ok === false}
      selected={selected}
      view={query.view}
      copy={shell.database}
      title={shell.modules.database.title}
      description={shell.modules.database.description}
    />
  );
}
