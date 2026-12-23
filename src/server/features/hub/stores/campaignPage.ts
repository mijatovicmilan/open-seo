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

  // Help and Features share leaf slugs. Include the section before
  // truncating the complete ChatGPT campaign to Apple's limit.
  if (!slug.startsWith("gpt-")) return null;
  const matches = paths.filter((path) => {
    const parts = path.split("/").filter(Boolean);
    const page = (parts.at(-1) ?? "home").toLowerCase();
    const section = parts.length > 1 ? parts[0] : undefined;
    const prefix =
      section === "help" ? "help-" : section === "features" ? "feat-" : "";
    return `gpt-${prefix}${page}`.slice(0, 30).replace(/-+$/, "") === slug;
  });
  return matches.length === 1 ? (matches[0] ?? null) : null;
}
