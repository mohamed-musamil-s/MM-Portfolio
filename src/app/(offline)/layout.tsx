import { PublicShell } from "@/components/public/PublicShell";

/**
 * The offline page lives outside the (public) group: no name splash, no analytics, no
 * offline notice. The service worker saves this page and serves it at whatever address
 * failed to load, so it must not depend on the address it's shown at.
 */
export default function OfflineLayout({ children }: LayoutProps<"/">) {
  return <PublicShell>{children}</PublicShell>;
}
