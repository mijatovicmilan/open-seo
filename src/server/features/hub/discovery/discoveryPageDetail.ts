import { sort } from "remeda";
import { GscHistoryRepository } from "@/server/features/gsc-history/repositories/GscHistoryRepository";
import { MONITORING_OPERATOR } from "@/shared/trafficSources";
import type { CrawlerKind } from "@/types/schemas/hub-crawlers";
import { crawlerKind } from "../crawlers/CrawlersService";
import { addDays } from "../hubDb";
import type { DiscoveryRepository } from "./DiscoveryRepository";
import { pathOnSite, visitGroup } from "./discoveryPages";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): the
// page drawer's blocks beyond the timeline, in URL Inspection's order:
// the page's Google search by day against the period before, its
// crawls by kind, which AI assistants sent visits, and the queries it
// was shown for. Each reads rows the drawer already loaded, except the
// queries.

const TOP_QUERIES = 10;
/** Query and page rows read before merging a page's URL variants. */
const QUERY_ROWS = 50;

type Range = { start: string; end: string };

export type SearchDay = {
  date: string;
  clicks: number;
  impressions: number;
  /** The same position in the period before. */
  previous: { clicks: number; impressions: number };
};

/** Search Console clicks and impressions per day of the search range for
 *  one page, each with the day `days` earlier. `rows` must cover both
 *  periods. */
export function searchSeries(input: {
  rows: readonly {
    page: string;
    date: string;
    clicks: number;
    impressions: number;
  }[];
  path: string;
  site: string | null;
  range: Range | null;
  days: number;
}): SearchDay[] {
  const { range, days } = input;
  if (!range) return [];
  const byDay = new Map<string, { clicks: number; impressions: number }>();
  for (const row of input.rows) {
    if (pathOnSite(row.page, input.site) !== input.path) continue;
    const day = byDay.get(row.date) ?? { clicks: 0, impressions: 0 };
    day.clicks += row.clicks;
    day.impressions += row.impressions;
    byDay.set(row.date, day);
  }
  const out: SearchDay[] = [];
  for (let date = range.start; date <= range.end; date = addDays(date, 1)) {
    const day = byDay.get(date);
    const before = byDay.get(addDays(date, -days));
    out.push({
      date,
      clicks: day?.clicks ?? 0,
      impressions: day?.impressions ?? 0,
      previous: {
        clicks: before?.clicks ?? 0,
        impressions: before?.impressions ?? 0,
      },
    });
  }
  return out;
}

/** The page's URLs as Search Console reports them (http, www, ...). */
export function searchUrls(
  rows: readonly { page: string }[],
  path: string,
  site: string | null,
): string[] {
  return [
    ...new Set(
      rows
        .map((row) => row.page)
        .filter((page) => pathOnSite(page, site) === path),
    ),
  ];
}

export type CrawlKindTotal = {
  kind: CrawlerKind;
  requests: number;
  errors: number;
};

/** Crawler requests in the range by kind, uptime monitors left out. */
export function crawlKinds(
  rows: Awaited<ReturnType<typeof DiscoveryRepository.crawlerDays>>,
  range: Range,
): CrawlKindTotal[] {
  const kinds = new Map<CrawlerKind, CrawlKindTotal>();
  for (const row of rows) {
    if (row.operator === MONITORING_OPERATOR) continue;
    if (row.date < range.start || row.date > range.end) continue;
    const kind = crawlerKind(row.role, row.operator);
    const total = kinds.get(kind) ?? { kind, requests: 0, errors: 0 };
    total.requests += row.requests;
    if (row.statusClass === "4xx" || row.statusClass === "5xx") {
      total.errors += row.requests;
    }
    kinds.set(kind, total);
  }
  return sort([...kinds.values()], (a, b) => b.requests - a.requests);
}

/** Sessions that landed here from AI assistants, per assistant. */
export function aiReferrals(
  rows: readonly {
    date: string;
    channel: string;
    source: string;
    sessions: number;
  }[],
  range: Range,
): { source: string; sessions: number }[] {
  const bySource = new Map<string, number>();
  for (const row of rows) {
    if (row.date < range.start || row.date > range.end) continue;
    if (visitGroup(row.channel, row.source) !== "ai") continue;
    bySource.set(row.source, (bySource.get(row.source) ?? 0) + row.sessions);
  }
  return sort(
    [...bySource].map(([source, sessions]) => ({ source, sessions })),
    (a, b) => b.sessions - a.sessions,
  );
}

export type TopQuery = {
  query: string;
  clicks: number;
  impressions: number;
  /** Impression-weighted average position. */
  position: number;
};

/** The queries the page was shown for in the search range, most
 *  impressions first, its URL variants merged. */
export async function topQueries(
  projectId: string,
  urls: string[],
  range: Range | null,
): Promise<TopQuery[]> {
  if (!range || urls.length === 0) return [];
  const rows = await GscHistoryRepository.aggregateQueryPages(
    projectId,
    range,
    QUERY_ROWS,
    urls,
  );
  const merged = new Map<string, TopQuery & { weighted: number }>();
  for (const row of rows) {
    const entry = merged.get(row.query) ?? {
      query: row.query,
      clicks: 0,
      impressions: 0,
      position: 0,
      weighted: 0,
    };
    entry.clicks += row.clicks;
    entry.impressions += row.impressions;
    entry.weighted += row.position * row.impressions;
    merged.set(row.query, entry);
  }
  return sort(
    [...merged.values()],
    (a, b) => b.impressions - a.impressions || b.clicks - a.clicks,
  )
    .slice(0, TOP_QUERIES)
    .map(({ weighted, ...entry }) => ({
      ...entry,
      position: entry.impressions > 0 ? weighted / entry.impressions : 0,
    }));
}
