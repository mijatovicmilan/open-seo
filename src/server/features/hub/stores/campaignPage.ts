import { normalizePath } from "@/shared/hubPath";

// Seenly growth hub, Stores (fork feature, see FORK-CHANGES.md): which site
// page a store campaign stands for. The site tags its store links with the
// page's slug (App Store ct, Play utm_campaign), so "how-to-track-weight"
// is /blog/how-to-track-weight. A full URL or path also works.

const HOME = new Set(["home", "homepage", "index", "landing"]);

/** The site page `campaign` names, or null when none matches clearly. */
export function campaignPage(
  campaign: string,
  paths: readonly string[],
): string | null {
  const text = campaign.trim();
  if (!text) return null;
  const known = new Set(paths);

  if (text.startsWith("/") || text.includes("://")) {
    const path = normalizePath(text);
    return path && known.has(path) ? path : null;
  }

  const slug = text.toLowerCase().replace(/^\/+|\/+$/g, "");
  if (HOME.has(slug) && known.has("/")) return "/";
  const exact = paths.find((path) => path.toLowerCase() === `/${slug}`);
  if (exact) return exact;
  const bySlug = paths.filter(
    (path) => path.toLowerCase().split("/").pop() === slug,
  );
  // Two pages with the same last segment: the campaign is ambiguous.
  if (bySlug.length) return bySlug.length === 1 ? (bySlug[0] ?? null) : null;

  // ChatGPT referrals use four of Apple's 30 characters. Match the same
  // truncation as the site, never a partial prefix or an ambiguous token.
  if (!slug.startsWith("gpt-")) return null;
  const matches = paths.filter((path) => {
    const page = path === "/" ? "home" : path.toLowerCase().split("/").pop();
    return page && `gpt-${page.slice(0, 26).replace(/-+$/, "")}` === slug;
  });
  return matches.length === 1 ? (matches[0] ?? null) : null;
}
