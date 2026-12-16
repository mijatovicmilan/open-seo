import { CRAWLER_KINDS, type CrawlerKind } from "@/types/schemas/hub-crawlers";
import {
  gapNotes,
  metric,
  searchVisits,
  share,
  sourceGap,
  step,
  sum,
  type FlowInput,
  type FlowMetric,
  type FlowPeriod,
  type FlowStep,
} from "./flowModel";

// Seenly growth hub, Flow (fork feature, see FORK-CHANGES.md): the first
// three steps (found, indexed, shown) of the eight from being found to
// paying; flowPeopleSteps.ts has the rest. Each says its number against the range
// before, the share that moves on (and what it is a share of), its sources,
// and, when it has nothing, why and the fix. Pages and visits count per
// page for a page's flow: its crawls, its index state, its impressions,
// the sessions that landed on it and their clicks and signups.

const CRAWLER_LABELS: Record<CrawlerKind, string> = {
  search_engine: "Search engines",
  training: "AI training",
  ai_search: "AI search",
  user_fetch: "AI assistants (fetching for a person)",
  probably_ai: "Probably AI (unconfirmed)",
  other: "Other bots",
};

const crawlRequests = (period: FlowPeriod) =>
  sum(Object.values(period.crawl.requests));

function found(input: FlowInput): FlowStep {
  const page = input.scope === "page";
  const { index } = input;
  const requests: FlowMetric[] = CRAWLER_KINDS.map((kind) =>
    metric(
      `requests_${kind}`,
      CRAWLER_LABELS[kind],
      (period) => period.crawl.requests[kind],
      input,
    ),
  );
  return step({
    id: "found",
    label: "Found",
    unit: page ? "crawler requests" : "pages read by crawlers",
    value: page ? crawlRequests(input.current) : input.current.crawl.pages,
    previous: page ? crawlRequests(input.previous) : input.previous.crawl.pages,
    metrics: [
      ...(page
        ? []
        : [
            metric(
              "pages_search",
              "Read by search engines",
              (p) => p.crawl.searchPages,
              input,
            ),
            metric(
              "pages_ai",
              "Read by AI crawlers",
              (p) => p.crawl.aiPages,
              input,
            ),
            metric("requests", "Crawler requests", crawlRequests, input),
          ]),
      ...requests,
    ],
    byChannel: null,
    toNext: {
      share: page ? null : share(index.googleIndexed, index.sitemapPages),
      previous: null,
      label: "of sitemap pages are indexed by Google",
    },
    states: [input.sources.cloudflare],
    empty: sourceGap(input.sources.cloudflare),
    notes: ["Uptime monitors are left out."],
  });
}

/** A metric of today's state: no previous value. */
const now = (key: string, label: string, value: number | null) => ({
  key,
  label,
  value,
  previous: null,
});

function indexed(input: FlowInput): FlowStep {
  const { index, sources } = input;
  const bing = sourceGap(sources.bing_index) === null;
  const empty =
    sourceGap(sources.sitemap) ??
    (index.sitemapPages === 0 && input.scope === "site"
      ? {
          reason: "The sitemap lists no pages.",
          fix: "Check the sitemap the project's domain serves",
          href: "#source-sitemap",
        }
      : null) ??
    sourceGap(sources.url_inspection);
  return step({
    id: "indexed",
    label: "Indexed",
    unit:
      input.scope === "page"
        ? "indexed by Google (1 or 0)"
        : "sitemap pages indexed by Google",
    value: index.googleIndexed,
    previous: null,
    metrics: [
      now("sitemap_pages", "Sitemap pages", index.sitemapPages),
      now("google_indexed", "Indexed by Google", index.googleIndexed),
      now("bing_indexed", "Indexed by Bing", bing ? index.bingIndexed : null),
      now("not_inspected", "Not inspected yet", index.notInspected),
    ],
    byChannel: null,
    toNext: {
      share:
        input.scope === "page"
          ? null
          : share(index.indexedShown, index.googleIndexed),
      previous: null,
      label: "of indexed pages were shown in Google search",
    },
    states: [sources.sitemap, sources.url_inspection, sources.bing_index],
    empty,
    notes: [
      "Index state is today's, so it has no previous value.",
      ...(index.googleReason ? [`Google: ${index.googleReason}`] : []),
      ...gapNotes([sources.bing_index]),
    ],
  });
}

const impressions = (period: FlowPeriod) =>
  period.search.googleImpressions + period.search.bingImpressions;

function shown(input: FlowInput): FlowStep {
  const { sources } = input;
  const google = sourceGap(sources.search_console);
  const bing = sourceGap(sources.bing);
  const ai = sourceGap(sources.gsc_ai);
  return step({
    id: "shown",
    label: "Shown",
    unit: "search impressions (Google and Bing)",
    value: impressions(input.current),
    previous: impressions(input.previous),
    metrics: [
      metric(
        "google_impressions",
        "Google impressions",
        (p) => (google ? null : p.search.googleImpressions),
        input,
      ),
      metric(
        "google_clicks",
        "Google clicks",
        (p) => (google ? null : p.search.googleClicks),
        input,
      ),
      metric(
        "bing_impressions",
        "Bing impressions",
        (p) => (bing ? null : p.search.bingImpressions),
        input,
      ),
      metric(
        "bing_clicks",
        "Bing clicks",
        (p) => (bing ? null : p.search.bingClicks),
        input,
      ),
      metric(
        "ai_impressions",
        "Google AI search impressions",
        (p) => (ai ? null : p.search.aiImpressions),
        input,
      ),
    ],
    byChannel: null,
    toNext: {
      share: share(
        searchVisits(input.current.visits),
        impressions(input.current),
      ),
      previous: share(
        searchVisits(input.previous.visits),
        impressions(input.previous),
      ),
      label: "of search impressions became a visit",
    },
    states: [sources.search_console, sources.bing, sources.gsc_ai],
    // Either engine is enough to show something.
    empty: google && bing ? google : null,
    notes: [
      "Each engine counts its own reporting days, ending at its newest day.",
      ...gapNotes([sources.search_console, sources.bing, sources.gsc_ai]),
    ],
  });
}

export { found, indexed, shown };
