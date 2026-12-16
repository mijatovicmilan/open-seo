// Seenly growth hub, Index (fork feature, see FORK-CHANGES.md): what one
// page's index facts mean. Google's verdict and coverage state come from
// URL Inspection; Bing's state is derived from GetUrlInfo plus Bing's page
// impressions; a page that is not meant to rank (noindex, a redirect, an
// alternate, a utility page) is set apart so it is not counted as a problem.

export type GoogleState = "indexed" | "not_indexed" | "unknown";
export type BingState = "indexed" | "crawled" | "unknown";
export type NotMeantToRank = "noindex" | "redirect" | "canonical" | "utility";

export type InspectionFacts = {
  verdict: string;
  coverageState: string | null;
  indexingState: string | null;
  pageFetchState: string | null;
};

/** PASS (and PARTIAL, "valid with warnings") is indexed; everything else
 *  Google answered is not. */
export function googleState(inspection: InspectionFacts | null): GoogleState {
  if (!inspection) return "unknown";
  if (inspection.verdict === "PASS" || inspection.verdict === "PARTIAL") {
    return "indexed";
  }
  return inspection.verdict === "VERDICT_UNSPECIFIED"
    ? "unknown"
    : "not_indexed";
}

/** Impressions prove Bing indexed it; a crawl date alone proves only that
 *  Bing fetched it. */
export function bingState(input: {
  impressions: number;
  lastCrawledAt: string | null;
}): BingState {
  if (input.impressions > 0) return "indexed";
  return input.lastCrawledAt ? "crawled" : "unknown";
}

// Pages nobody searches for: sign-in, account, cart, legal, thank-you,
// search results, feeds, and paginated archives.
const UTILITY_PATH =
  /^\/(?:.*\/)?(?:log-?in|log-?out|sign-?in|sign-?up|sign-?out|register|account|my-account|profile|settings|dashboard|admin|cart|basket|checkout|search|privacy(?:-policy)?|terms(?:-of-(?:service|use))?|tos|cookies?(?:-policy)?|legal|imprint|impressum|disclaimer|thank-?you|thanks|unsubscribe|reset-password|forgot-password|feed|rss|404|500)(?:\/|$)|\/page\/\d+$|\.(?:xml|txt|json)$/i;

/** Why the page should stay out of the index, or null when it should rank. */
export function notMeantToRank(
  path: string,
  inspection: InspectionFacts | null,
  bingHttpStatus: number | null,
): NotMeantToRank | null {
  const coverage = inspection?.coverageState?.toLowerCase() ?? "";
  if (
    inspection?.indexingState === "BLOCKED_BY_META_TAG" ||
    inspection?.indexingState === "BLOCKED_BY_HTTP_HEADER" ||
    coverage.includes("noindex")
  ) {
    return "noindex";
  }
  if (
    coverage.includes("page with redirect") ||
    (bingHttpStatus !== null && bingHttpStatus >= 300 && bingHttpStatus < 400)
  ) {
    return "redirect";
  }
  if (coverage.includes("alternate page with proper canonical")) {
    return "canonical";
  }
  return UTILITY_PATH.test(path) ? "utility" : null;
}

/** Who can clear a reason: the site (a fix in its pages, server, sitemap
 *  or robots.txt) or Google (a choice it makes, nudged by better pages and
 *  links), as Search Console's report names its Source column. */
export type ReasonSource = "website" | "google";

type Reason = {
  key: string;
  match: RegExp;
  label: string;
  fix: string;
  source: ReasonSource;
};

// Search Console's coverage states, most specific first, each with the
// fix that usually works. Matched case-insensitively.
const REASONS: readonly Reason[] = [
  {
    key: "crawled_not_indexed",
    match: /crawled.*currently not indexed/i,
    label: "Crawled, not indexed",
    fix: "Google read the page and chose not to index it. Make it more useful and distinct from your other pages, link to it from pages that rank, then request indexing.",
    source: "google",
  },
  {
    key: "discovered_not_indexed",
    match: /discovered.*currently not indexed/i,
    label: "Discovered, not crawled yet",
    fix: "Google knows the URL but has not fetched it. Link to it from crawled pages and keep it in the sitemap; this often clears with time.",
    source: "google",
  },
  {
    key: "unknown_to_google",
    match: /unknown to google/i,
    label: "Unknown to Google",
    fix: "Google has never seen the URL. Add it to the sitemap, link to it from another page, and request indexing in Search Console.",
    source: "website",
  },
  {
    key: "duplicate_google_canonical",
    match: /google chose different canonical/i,
    label: "Google picked another canonical",
    fix: "Google prefers another URL with similar content. Make this page distinct, or point its canonical at the URL Google chose.",
    source: "google",
  },
  {
    key: "duplicate_no_canonical",
    match: /duplicate without user-selected canonical/i,
    label: "Duplicate without a canonical",
    fix: "Add a rel=canonical pointing at the version you want indexed.",
    source: "website",
  },
  {
    key: "soft_404",
    match: /soft 404/i,
    label: "Soft 404",
    fix: "The page looks empty or like an error page. Give it real content, or answer 404 or 410 if it is gone.",
    source: "website",
  },
  {
    key: "not_found",
    match: /not found \(404\)|404/i,
    label: "Not found (404)",
    fix: "Restore the page, or redirect it to its replacement and take it out of the sitemap.",
    source: "website",
  },
  {
    key: "server_error",
    match: /server error|5xx/i,
    label: "Server error",
    fix: "The server failed when Google fetched the page. Fix the error, then request indexing.",
    source: "website",
  },
  {
    key: "redirect_error",
    match: /redirect error/i,
    label: "Redirect error",
    fix: "The redirect loops, is too long or points at a bad URL. Make it a single redirect to a live page.",
    source: "website",
  },
  {
    key: "robots_blocked",
    match: /blocked by robots\.txt/i,
    label: "Blocked by robots.txt",
    fix: "Allow the page in robots.txt if it should rank; otherwise take it out of the sitemap.",
    source: "website",
  },
  {
    key: "access_denied",
    match: /\(401\)|\(403\)|unauthorized|forbidden|4xx/i,
    label: "Access denied",
    fix: "Google was refused access. Make the page public, or take it out of the sitemap.",
    source: "website",
  },
  {
    key: "indexed_blocked",
    match: /indexed, though blocked/i,
    label: "Indexed, though blocked",
    fix: "Robots.txt blocks a page Google indexed anyway. Unblock it, or let Google crawl it and add noindex.",
    source: "website",
  },
];

const OTHER: Omit<Reason, "match"> = {
  key: "other",
  label: "Other",
  fix: "Open the inspection in Search Console for Google's details.",
  source: "google",
};

/** The reason a page that should rank is not indexed, with its fix. */
export function notIndexedReason(
  coverageState: string | null,
): Omit<Reason, "match"> {
  const found = REASONS.find((reason) =>
    reason.match.test(coverageState ?? ""),
  );
  if (found) {
    const { match: _match, ...reason } = found;
    return reason;
  }
  return coverageState ? { ...OTHER, label: coverageState } : OTHER;
}

/** A page that should not rank but is listed in the sitemap. */
export const IN_SITEMAP_BY_MISTAKE = {
  key: "listed_not_meant_to_rank",
  label: "In the sitemap, not meant to rank",
  fix: "The sitemap should list only pages you want indexed. Take redirects, noindex pages and alternates out of it.",
  source: "website",
} as const;
