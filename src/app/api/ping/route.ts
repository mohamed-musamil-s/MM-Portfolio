import { withApi } from "@/lib/server/http/with-api";

/**
 * Connection check for the offline page and notice (docs/screens/OFFLINE_BUSINESS.md §2):
 * 204, no body, no database. Any answer means the visitor can reach the site.
 */
const reachable = withApi(async () => new Response(null, { status: 204 }));

export const GET = reachable;
export const HEAD = reachable;
