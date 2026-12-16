import { fmtInt, type GridColumn } from "@/client/components/optic";
import { Delta } from "../viz/Delta";
import { CrawlCell, GoogleState, Num, VisitsCell } from "./cells";
import {
  shortDay,
  type DiscoveryPagesData,
  type DiscoveryRow,
} from "./discoveryQueries";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): the
// pages table's columns and how they sort. Only the columns whose source
// is connected and that hold a number for some page (a column empty for
// the whole project gives its room to the rest); the source of each is in
// its header's tooltip. Numbers sit
// right with the change against the period before under them; Bing's
// state lives in the drawer and the "Bing, not Google" filter.

const nil = <span className="o-nil">–</span>;

export type Sources = DiscoveryPagesData["sources"];
type Previous = DiscoveryPagesData["previous"];

/** The first day with crawler data, when it is inside the range: a range
 *  longer than the Cloudflare history counts only the days it has. */
export function crawlersSince(
  data: DiscoveryPagesData | undefined,
): string | null {
  const from = data?.crawlersDataFrom;
  return from && data && from > data.range.crawls.start ? from : null;
}

/** A count with its change under it; a dash when both periods are 0. */
function counted(current: number, previous: number | null) {
  if (!current && !previous) return nil;
  return (
    <Num
      value={current ? fmtInt(current) : nil}
      sub={
        previous === null ? null : (
          <Delta delta={{ current, previous, better: "up" }} />
        )
      }
    />
  );
}

export function columnsFor(input: {
  sources: Sources;
  crawlersFrom: string | null;
  /** Each page's totals in the period before; null while loading. */
  previous: Previous | null;
  days: number;
  /** Every page, once loaded: a column no page has a number in is left
   *  out. */
  rows: DiscoveryRow[] | null;
}): GridColumn<DiscoveryRow>[] {
  const { sources, crawlersFrom, previous, days, rows } = input;
  const any = (value: (row: DiscoveryRow) => number) =>
    !rows || rows.some((row) => value(row) > 0);
  const before = (row: DiscoveryRow) =>
    previous
      ? (previous[row.path] ?? { clicks: 0, impressions: 0, visits: 0 })
      : null;
  const columns: (GridColumn<DiscoveryRow> | false)[] = [
    {
      id: "path",
      header: "Page",
      width: "minmax(160px, 1fr)",
      sortable: true,
      cell: (row) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-(--o-ink)" title={row.url}>
            {row.path}
          </span>
          {row.inSitemap ? null : (
            <span className="o-disc-num-sub text-left">Not in the sitemap</span>
          )}
        </span>
      ),
    },
    sources.inspection && {
      id: "google",
      header: "Google",
      width: "minmax(150px, 236px)",
      hideBelow: 560,
      help: "Google's index state from URL Inspection, or why the page is not meant to rank.",
      cell: (row) => <GoogleState row={row} />,
    },
    sources.crawlers && {
      id: "crawl",
      header: crawlersFrom
        ? `Crawls since ${shortDay(crawlersFrom)}`
        : "Crawls",
      width: crawlersFrom ? "128px" : "96px",
      align: "end",
      sortable: true,
      hideBelow: 720,
      help: `Crawler requests in the range (Cloudflare, UTC days), with the AI crawlers' share and 4xx/5xx answers under it.${crawlersFrom ? ` Cloudflare data starts ${shortDay(crawlersFrom)}, so the days before it count nothing.` : ""}`,
      cell: (row) => <CrawlCell row={row} />,
    },
    sources.search &&
      any((row) => row.search.impressions) && {
        id: "impressions",
        header: "Impr.",
        width: "84px",
        align: "end",
        sortable: true,
        hideBelow: 640,
        help: `Search Console impressions in the range (Pacific days), against the ${days} days before.`,
        cell: (row) =>
          counted(row.search.impressions, before(row)?.impressions ?? null),
      },
    sources.search &&
      any((row) => row.search.clicks) && {
        id: "clicks",
        header: "Clicks",
        width: "80px",
        align: "end",
        sortable: true,
        help: `Search Console clicks in the range (Pacific days), against the ${days} days before.`,
        cell: (row) => counted(row.search.clicks, before(row)?.clicks ?? null),
      },
    sources.ai &&
      any((row) => row.aiImpressions) && {
        id: "ai",
        header: "AI Overviews",
        width: "104px",
        align: "end",
        sortable: true,
        hideBelow: 1000,
        help: "Impressions in Google's AI Overviews and AI Mode (Search Console's AI search figures).",
        cell: (row) => (row.aiImpressions ? fmtInt(row.aiImpressions) : nil),
      },
    sources.traffic && {
      id: "visits",
      header: "Visits",
      width: "120px",
      align: "end",
      sortable: true,
      help: `Sessions that landed on the page (PostHog), against the ${days} days before. The bar splits them by channel: AI assistants, Google, Bing, direct, other.`,
      cell: (row) => (
        <VisitsCell
          row={row}
          previous={before(row)?.visits ?? null}
          partial={days === 7}
        />
      ),
    },
    sources.traffic &&
      any(
        (row) =>
          row.cta.signupsFirst + row.cta.signupsLast + row.cta.clicksLast,
      ) && {
        id: "signups",
        header: "Signups",
        width: "84px",
        align: "end",
        sortable: true,
        hideBelow: 640,
        help: "Signups from sessions that landed here (first page); under it, signups whose CTA was clicked on this page (last page).",
        cell: (row) =>
          row.cta.signupsFirst + row.cta.signupsLast + row.cta.clicksLast >
          0 ? (
            <Num
              title={`CTA clicks here: ${fmtInt(row.cta.clicksLast)}; from sessions landing here: ${fmtInt(row.cta.clicksFirst)}`}
              value={row.cta.signupsFirst ? fmtInt(row.cta.signupsFirst) : nil}
              sub={
                row.cta.signupsLast
                  ? `${fmtInt(row.cta.signupsLast)} last page`
                  : null
              }
            />
          ) : (
            nil
          ),
      },
    sources.stores &&
      any((row) =>
        row.store ? row.store.downloads + row.store.pageViews : 0,
      ) && {
        id: "store",
        header: "Store",
        width: "88px",
        align: "end",
        hideBelow: 1100,
        help: "App Store and Google Play downloads from campaigns named after the page; listing views under it.",
        cell: (row) =>
          row.store ? (
            <Num
              value={fmtInt(row.store.downloads)}
              sub={`${fmtInt(row.store.pageViews)} views`}
            />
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
  impressions: (row) => row.search.impressions,
  clicks: (row) => row.search.clicks,
  ai: (row) => row.aiImpressions,
  visits: (row) => row.visits.total,
  signups: (row) => row.cta.signupsFirst + row.cta.signupsLast,
};
