import { fmtInt, type GridColumn } from "@/client/components/optic";
import { BingState, CrawlCell, GoogleState, VisitsCell } from "./cells";
import {
  shortDay,
  type DiscoveryPagesData,
  type DiscoveryRow,
} from "./discoveryQueries";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): the
// pages table's columns, each headed by its source, and how they sort.

const nil = <span className="o-nil">–</span>;

export type Sources = DiscoveryPagesData["sources"];

/** The first day with crawler data, when it is inside the range: a range
 *  longer than the Cloudflare history counts only the days it has. Read
 *  optionally, for responses that do not carry it. */
export function crawlersSince(
  data: DiscoveryPagesData | undefined,
): string | null {
  if (!data || !("crawlersDataFrom" in data)) return null;
  const from: unknown = data.crawlersDataFrom;
  return typeof from === "string" && from > data.range.crawls.start
    ? from
    : null;
}

export function columnsFor(
  sources: Sources,
  crawlersFrom: string | null,
): GridColumn<DiscoveryRow>[] {
  const columns: (GridColumn<DiscoveryRow> | false)[] = [
    {
      id: "path",
      header: "Page",
      width: "minmax(180px, 1fr)",
      sortable: true,
      cell: (row) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-(--o-ink)" title={row.url}>
            {row.path}
          </span>
          {row.inSitemap ? null : (
            <span className="text-xs text-(--o-ink-3)">Not in the sitemap</span>
          )}
        </span>
      ),
    },
    sources.inspection && {
      id: "google",
      header: "Google · Inspection",
      width: "minmax(130px, 200px)",
      help: "Google's index verdict from URL Inspection, or why the page should not rank.",
      cell: (row) => <GoogleState row={row} />,
    },
    sources.bing && {
      id: "bing",
      header: "Bing",
      width: "132px",
      hideBelow: 900,
      help: "Bing Webmaster Tools. Indexed: shown in Bing's results in 90 days. Crawled, no proof: fetched but never shown.",
      cell: (row) => <BingState row={row} />,
    },
    sources.crawlers && {
      id: "crawl",
      header: crawlersFrom
        ? `Crawlers · since ${shortDay(crawlersFrom)}`
        : "Crawlers · Cloudflare",
      width: crawlersFrom ? "168px" : "136px",
      align: "end",
      sortable: true,
      hideBelow: 720,
      help: `Crawler requests in the range (UTC days, from Cloudflare), the AI crawlers' share, and 4xx/5xx answers.${crawlersFrom ? ` Cloudflare data starts ${shortDay(crawlersFrom)}, so the days before it count nothing.` : ""}`,
      cell: (row) => <CrawlCell row={row} />,
    },
    sources.search && {
      id: "clicks",
      header: "Search · GSC",
      width: "112px",
      align: "end",
      sortable: true,
      help: "Search Console clicks and impressions in the range (Pacific days).",
      cell: (row) =>
        row.search.impressions > 0 ? (
          <span
            className="o-tnum"
            title={`${fmtInt(row.search.impressions)} impressions`}
          >
            {fmtInt(row.search.clicks)}
            <span className="text-(--o-ink-3)">
              {" "}
              / {fmtInt(row.search.impressions)}
            </span>
          </span>
        ) : (
          nil
        ),
    },
    sources.ai && {
      id: "ai",
      header: "AI search · GSC",
      width: "104px",
      align: "end",
      sortable: true,
      hideBelow: 1000,
      help: "Impressions in Google's AI Overviews and AI Mode (Search Console's AI search figures).",
      cell: (row) => (row.aiImpressions ? fmtInt(row.aiImpressions) : nil),
    },
    sources.traffic && {
      id: "visits",
      header: "Visits · PostHog",
      width: "116px",
      align: "end",
      sortable: true,
      help: "Sessions that landed on the page, by channel: AI assistants, Google, Bing, direct, other.",
      cell: (row) => <VisitsCell row={row} />,
    },
    sources.traffic && {
      id: "signups",
      header: "Signups · PostHog",
      width: "112px",
      align: "end",
      sortable: true,
      hideBelow: 640,
      help: "Signups credited to the page: first page (the session landed here) · last page (the CTA was clicked here).",
      cell: (row) =>
        row.cta.signupsFirst + row.cta.signupsLast + row.cta.clicksLast > 0 ? (
          <span
            className="o-tnum"
            title={`CTA clicks here: ${fmtInt(row.cta.clicksLast)}; from sessions landing here: ${fmtInt(row.cta.clicksFirst)}`}
          >
            {fmtInt(row.cta.signupsFirst)}
            <span className="text-(--o-ink-3)">
              {" "}
              · {fmtInt(row.cta.signupsLast)}
            </span>
          </span>
        ) : (
          nil
        ),
    },
    sources.stores && {
      id: "store",
      header: "Store",
      width: "96px",
      align: "end",
      hideBelow: 1100,
      help: "App Store and Google Play listing views and downloads from campaigns named after the page.",
      cell: (row) =>
        row.store ? (
          <span
            className="o-tnum"
            title={`${fmtInt(row.store.pageViews)} listing views, ${fmtInt(row.store.downloads)} downloads`}
          >
            {fmtInt(row.store.downloads)}
            <span className="text-(--o-ink-3)">
              {" "}
              / {fmtInt(row.store.pageViews)}
            </span>
          </span>
        ) : (
          nil
        ),
    },
  ];
  return columns.filter((column) => column !== false);
}

export const SORT_VALUE: Record<
  string,
  (row: DiscoveryRow) => number | string
> = {
  path: (row) => row.path,
  crawl: (row) => row.crawl.total,
  clicks: (row) => row.search.clicks,
  ai: (row) => row.aiImpressions,
  visits: (row) => row.visits.total,
  signups: (row) => row.cta.signupsFirst + row.cta.signupsLast,
};
