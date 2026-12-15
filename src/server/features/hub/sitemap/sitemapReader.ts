import { XMLParser } from "fast-xml-parser";
import { publicFetch } from "@/server/lib/public-fetch";
import { readBodyCapped } from "@/server/lib/audit/html-response";
import { normalizeAndValidateStartUrl } from "@/server/lib/audit/url-policy";
import { isOnSite, normalizePath } from "@/shared/hubPath";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): the site's pages
// from its sitemaps. The audit's discovery drops <lastmod> and stops at the
// first origin, so this reader keeps both: robots.txt Sitemap lines first,
// then the usual locations, through sitemap indexes, on the project's
// domain and its subdomains (www included).

const USER_AGENT = "Mozilla/5.0 (compatible; SeenlySitemapSync/1.0)";
const TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 5;
const MAX_DOC_BYTES = 10 * 1024 * 1024;
const MAX_DOCS = 50;
const MAX_DEPTH = 3;
const MAX_PAGES = 50_000;
const FALLBACKS = ["/sitemap.xml", "/sitemap_index.xml", "/sitemap-index.xml"];

const xml = new XMLParser({
  ignoreAttributes: true,
  isArray: (name) => name === "sitemap" || name === "url",
});

export type SitemapPage = { url: string; path: string; lastmod: string | null };

export type SitemapReadResult = {
  pages: SitemapPage[];
  /** Sitemap documents that answered with a sitemap. */
  sitemaps: string[];
  /** Documents that failed, with why. */
  failures: { url: string; reason: string }[];
};

async function get(url: string): Promise<Response | null> {
  let next = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    // Every hop, redirects included: blocked hosts and names that resolve
    // to a private address never get a request.
    const current = await normalizeAndValidateStartUrl(next).catch(() => null);
    if (!current) return null;
    const response = await publicFetch(current, {
      headers: {
        "user-agent": USER_AGENT,
        accept: "application/xml,text/xml,text/plain,*/*",
      },
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status < 300 || response.status >= 400) return response;
    const location = response.headers.get("location");
    await response.body?.cancel();
    if (!location) return null;
    next = new URL(location, current).toString();
  }
  return null;
}

async function bodyText(
  url: string,
  response: Response,
): Promise<string | null> {
  const gzipped =
    url.toLowerCase().endsWith(".gz") ||
    (response.headers.get("content-type") ?? "").includes("gzip");
  if (!gzipped) return readBodyCapped(response, MAX_DOC_BYTES);
  if (!response.body) return "";
  const inflated = new Response(
    response.body.pipeThrough(new DecompressionStream("gzip")),
  );
  return readBodyCapped(inflated, MAX_DOC_BYTES);
}

function text(value: unknown): string | null {
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "number") return String(value);
  return null;
}

function entries(value: unknown): { loc: string; lastmod: string | null }[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry: unknown) => {
    if (!entry || typeof entry !== "object") return [];
    const loc = text(Reflect.get(entry, "loc"));
    return loc ? [{ loc, lastmod: text(Reflect.get(entry, "lastmod")) }] : [];
  });
}

function parseSitemap(body: string): {
  sitemaps: { loc: string; lastmod: string | null }[];
  urls: { loc: string; lastmod: string | null }[];
} | null {
  const head = body.trimStart().slice(0, 500).toLowerCase();
  if (!head.includes("<urlset") && !head.includes("<sitemapindex")) return null;
  const parsed: unknown = xml.parse(body);
  if (!parsed || typeof parsed !== "object") return null;
  const index: unknown = Reflect.get(parsed, "sitemapindex");
  const urlset: unknown = Reflect.get(parsed, "urlset");
  return {
    sitemaps: entries(
      index && typeof index === "object" ? Reflect.get(index, "sitemap") : null,
    ),
    urls: entries(
      urlset && typeof urlset === "object" ? Reflect.get(urlset, "url") : null,
    ),
  };
}

async function robotsSitemaps(origin: string): Promise<string[]> {
  try {
    const response = await get(`${origin}/robots.txt`);
    if (!response?.ok) {
      await response?.body?.cancel();
      return [];
    }
    const body = (await readBodyCapped(response, 500 * 1024)) ?? "";
    return [...body.matchAll(/^\s*sitemap\s*:\s*(\S+)/gim)].flatMap((match) =>
      match[1] ? [match[1]] : [],
    );
  } catch {
    return [];
  }
}

/** Reads every page the site's sitemaps list. */
export async function readSitemaps(domain: string): Promise<SitemapReadResult> {
  const origin = `https://${domain.replace(/^https?:\/\//, "").replace(/\/.*$/, "")}`;
  const fromRobots = (await robotsSitemaps(origin)).filter((url) =>
    isOnSite(url, domain),
  );
  const queue = (
    fromRobots.length > 0
      ? fromRobots
      : FALLBACKS.map((path) => `${origin}${path}`)
  ).map((url) => ({ url, depth: MAX_DEPTH }));
  const seen = new Set<string>();
  const pages = new Map<string, SitemapPage>();
  const sitemaps: string[] = [];
  const failures: SitemapReadResult["failures"] = [];
  const usingFallbacks = fromRobots.length === 0;

  while (queue.length > 0 && seen.size < MAX_DOCS && pages.size < MAX_PAGES) {
    const next = queue.shift();
    if (!next || seen.has(next.url)) continue;
    seen.add(next.url);
    let parsed: ReturnType<typeof parseSitemap> = null;
    try {
      const response = await get(next.url);
      if (!response?.ok) {
        await response?.body?.cancel();
        failures.push({
          url: next.url,
          reason: `HTTP ${response?.status ?? "no answer"}`,
        });
        continue;
      }
      const body = await bodyText(next.url, response);
      parsed = body === null ? null : parseSitemap(body);
      if (!parsed) {
        failures.push({
          url: next.url,
          reason: body === null ? "too large" : "not a sitemap",
        });
        continue;
      }
    } catch (error) {
      failures.push({
        url: next.url,
        reason: error instanceof Error ? error.message : "failed",
      });
      continue;
    }
    sitemaps.push(next.url);
    for (const child of parsed.sitemaps) {
      if (next.depth > 1 && isOnSite(child.loc, domain)) {
        queue.push({ url: child.loc, depth: next.depth - 1 });
      }
    }
    for (const entry of parsed.urls) {
      if (!isOnSite(entry.loc, domain)) continue;
      const path = normalizePath(entry.loc);
      if (!path || pages.has(path)) continue;
      pages.set(path, { url: entry.loc, path, lastmod: entry.lastmod });
      if (pages.size >= MAX_PAGES) break;
    }
    // One answering fallback location is the sitemap; skip the others.
    if (usingFallbacks)
      queue.splice(
        0,
        queue.length,
        ...queue.filter((item) => item.depth < MAX_DEPTH),
      );
  }

  return { pages: [...pages.values()], sitemaps, failures };
}
