// Seenly growth hub (fork feature, see FORK-CHANGES.md): the join key for
// everything page-level is (project_id, date, path), and every source
// reports pages differently (full URLs, paths, trailing slashes, query
// strings, index.html). Every hub table stores paths through this function.
//
// A path is the URL's pathname only: no scheme, host, query or fragment, no
// trailing slash (except the root "/"), "index.html" folded into its folder,
// repeated slashes collapsed and percent escapes in upper case. Letter case
// in the path is kept: servers treat it as significant.

const INDEX_FILE = /\/index\.(html?|php)$/i;
const BASE = "https://hub.invalid";

export function normalizePath(input: string | null | undefined): string | null {
  const raw = input?.trim();
  if (!raw) return null;
  let url: URL;
  try {
    // Scheme-less hosts ("example.com/a") are not paths; callers pass full
    // URLs or paths starting with "/".
    url = raw.startsWith("/")
      ? new URL(raw.replace(/^\/+/, "/"), BASE)
      : new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  let path = url.pathname
    .replace(/\/{2,}/g, "/")
    .replace(/%[0-9a-f]{2}/gi, (escape) => escape.toUpperCase())
    .replace(INDEX_FILE, "/");
  if (path.length > 1) path = path.replace(/\/+$/, "");
  return path || "/";
}

/** "WWW.Example.com." → "example.com": hosts compared without case, a
 *  trailing dot, a port or a leading "www.". */
export function normalizeHost(input: string | null | undefined): string | null {
  const raw = input?.trim().toLowerCase();
  if (!raw) return null;
  let host: string;
  try {
    host = new URL(raw.includes("://") ? raw : `https://${raw}`).hostname;
  } catch {
    return null;
  }
  return host.replace(/\.$/, "").replace(/^www\./, "") || null;
}

/** Whether a URL is on the project's site (its domain or a subdomain). */
export function isOnSite(
  url: string,
  domain: string | null | undefined,
): boolean {
  const site = normalizeHost(domain);
  if (!site) return false;
  let host: string | null;
  try {
    host = normalizeHost(new URL(url).hostname);
  } catch {
    return false;
  }
  return host === site || (host?.endsWith(`.${site}`) ?? false);
}
