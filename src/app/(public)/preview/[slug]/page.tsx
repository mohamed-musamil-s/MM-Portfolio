import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { LivePreview } from "@/components/public/LivePreview";
import { requireSession } from "@/lib/server/auth/guard";
import { getScreenContent } from "@/lib/server/content/screens";
import { getSectionVisibility } from "@/lib/server/settings/section-visibility";
import { isPreviewableScreen, PREVIEW_ALIASES } from "@/lib/shared/content/preview-protocol";
import { ROUTES } from "@/lib/shared/routes";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Preview", robots: { index: false, follow: false } };

/** Plain JSON (dates become ISO strings), like the editor's drafts. */
const toJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

/**
 * Live preview of a portfolio screen for Content Forge's preview frame
 * (docs/components/CONTENT_FORGE_BUSINESS.md §2b). Signed-in only; framable
 * by the same origin only (next.config.ts).
 */
export default async function PreviewPage({ params }: PageProps<"/preview/[slug]">) {
  const { slug } = await params;
  const alias = Object.hasOwn(PREVIEW_ALIASES, slug) ? PREVIEW_ALIASES[slug] : undefined;
  if (alias) {
    redirect(`${ROUTES.preview}/${alias}`);
  }
  if (!isPreviewableScreen(slug)) {
    notFound();
  }
  await requireSession(`${ROUTES.preview}/${slug}`);
  const [content, shared, sections] = await Promise.all([
    getScreenContent(slug),
    getScreenContent("shared"),
    getSectionVisibility(),
  ]);
  return (
    <LivePreview
      slug={slug}
      initialContent={toJson(content)}
      initialShared={toJson(shared)}
      visible={sections.visible}
    />
  );
}
