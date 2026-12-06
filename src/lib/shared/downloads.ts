/*
 * Site downloads (docs/features/DOWNLOADS.md): every downloadable file is served from
 * `/api/download/{key}`, so links never leave the site.
 */

export const DOWNLOAD_PATH = "/api/download/";

/** Hosts a download may be fetched from. Adding one is a deliberate code change (no open proxy). */
export const DOWNLOAD_HOSTS: readonly string[] = ["raw.githubusercontent.com"];

/** True for content links served by the download API: open in place, saved as a file. */
export const isDownloadHref = (href: string) => href.startsWith(DOWNLOAD_PATH);

/** An https address on an allowed host, with no credentials in it. */
export const isAllowedDownloadSource = (value: string): boolean => {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" && !url.username && !url.password && !url.port && DOWNLOAD_HOSTS.includes(url.hostname)
    );
  } catch {
    return false;
  }
};
