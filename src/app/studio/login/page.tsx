import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BodyScope } from "@/components/studio/BodyScope";
import { LoginFlow } from "@/components/studio/login/LoginFlow";
import { LoginShowcase, LoginShowcaseBand } from "@/components/studio/login/LoginShowcase";
import { getAccessCodeBoxes } from "@/lib/server/auth/credentials";
import { getCurrentSession } from "@/lib/server/auth/session";
import { getScreenContent } from "@/lib/server/content/screens";
import { getLogger } from "@/lib/server/logger";
import { safeStudioRedirect } from "@/lib/shared/routes";

// Content is edited in the database; render on every request.
export const dynamic = "force-dynamic";

const log = getLogger("auth");

/**
 * A numeric code of 4–8 digits gets one input box per digit (the count is stored with the admin,
 * docs/auth-security.md). Showing the boxes reveals the length, which the lockout makes an
 * acceptable trade for the faster entry. Anything else, or a failed lookup, uses a masked field.
 */
const codeBoxes = async (): Promise<number | null> => {
  try {
    return await getAccessCodeBoxes();
  } catch (err) {
    log.error({ err }, "login page: code format lookup failed");
    return null;
  }
};

export async function generateMetadata(): Promise<Metadata> {
  const { meta } = await getScreenContent("studio-login");
  return { title: meta.title, robots: { index: false, follow: false } };
}

const hasActiveSession = async (): Promise<boolean> => {
  try {
    return (await getCurrentSession()) !== null;
  } catch (err) {
    // Keep the form reachable; the login API will report the failure as a 500.
    log.error({ err }, "login page: session lookup failed");
    return false;
  }
};

/** /studio/login: split-screen, two-step sign-in (docs/screens/STUDIO_LOGIN_BUSINESS.md). */
export default async function StudioLoginPage({ searchParams }: PageProps<"/studio/login">) {
  const { next } = await searchParams;
  const redirectTo = safeStudioRedirect(typeof next === "string" ? next : null);

  if (await hasActiveSession()) {
    redirect(redirectTo);
  }

  const [content, boxes] = await Promise.all([getScreenContent("studio-login"), codeBoxes()]);

  return (
    <main
      data-studio-theme="light"
      className="grid min-h-svh bg-background lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]"
    >
      <BodyScope theme="light" />
      <LoginShowcase showcase={content.showcase} />
      <div className="flex min-h-svh flex-col lg:min-h-0">
        <LoginShowcaseBand showcase={content.showcase} />
        <LoginFlow content={content} redirectTo={redirectTo} codeLength={boxes} />
      </div>
    </main>
  );
}
