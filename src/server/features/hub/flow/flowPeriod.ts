import { BingRepository } from "@/server/features/bing/repositories/BingRepository";
import { GscHistoryRepository } from "@/server/features/gsc-history/repositories/GscHistoryRepository";
import { normalizeHost } from "@/shared/hubPath";
import { MONITORING_OPERATOR } from "@/shared/trafficSources";
import type { CrawlerKind } from "@/types/schemas/hub-crawlers";
import { AI_CHANNEL, UNKNOWN_CHANNEL } from "@/types/schemas/hub-traffic";
import type { FlowChannel } from "@/types/schemas/hub-flow";
import { CrawlersRepository } from "../crawlers/CrawlersRepository";
import { crawlerKind } from "../crawlers/CrawlersService";
import { AI_KINDS, pathOnSite } from "../discovery/discoveryPages";
import { addDays, utcDay } from "../hubDb";
import { GscAiRepository } from "../index/GscAiRepository";
import type { RevenueRow } from "../revenue/RevenueRepository";
import { StoresService } from "../stores/StoresService";
import { creditedClick } from "../traffic/attribution";
import type { KeyEventCount } from "../traffic/keyEventCounts";
import { TrafficRepository } from "../traffic/TrafficRepository";
import { zonedDay, zonedDayStart } from "../traffic/zonedDays";
import type { HubProject } from "../types";
import {
  emptyChannels,
  sum,
  type ChannelCounts,
  type FlowPeriod,
  type StoreNumbers,
} from "./flowModel";
import { tallyPage, type FlowPageTally } from "./flowPages";

// Seenly growth hub, Flow (fork feature, see FORK-CHANGES.md): one range's
// numbers, read through the area repositories and services, site-wide or
// for one page. Each source keeps its own days: UTC for crawls, stores and
// revenue, the analytics zone for visits, and search up to Google's newest
// final day (Bing on the same days), or Bing's newest without Google.

const DAY_MS = 86_400_000;
const PAGE_LIMIT = 5_000;

export type Range = { start: string; end: string };

/** The `days` ending at `end`, or the `days` before them (offset 1). */
export function windowOf(end: string, days: number, offset: 0 | 1): Range {
  const last = addDays(end, -days * offset);
  return { start: addDays(last, -(days - 1)), end: last };
}

/** Where a visit, click or signup came from, in the Flow's channels. */
export function flowChannel(channel: string, source: string): FlowChannel {
  if (channel === AI_CHANNEL) return "ai";
  if (source === "google") return "google";
  if (source === "microsoft") return "bing";
  if (channel === "Direct") return "direct";
  if (!channel || channel === UNKNOWN_CHANNEL) return "unknown";
  if (/search/i.test(channel)) return "other_search";
  if (/referral|social|video/i.test(channel)) return "referral_social";
  return "other";
}

type DayRow = { date: string; clicks: number; impressions: number };

/** Each search engine's stored days, and the newest one each has. */
export type SearchSeries = {
  google: DayRow[];
  bing: DayRow[];
  ai: DayRow[];
};

/** The newest stored day, or null. */
export const newestDay = (rows: readonly DayRow[]) =>
  rows.reduce<string | null>(
    (last, row) => (last === null || row.date > last ? row.date : last),
    null,
  );

function windowFrom(rows: readonly DayRow[], days: number, offset: 0 | 1) {
  const end = newestDay(rows);
  return end ? windowOf(end, days, offset) : null;
}

const inRange = (range: Range | null) => (row: { date: string }) =>
  range !== null && row.date >= range.start && row.date <= range.end;

export async function loadSearchSeries(
  projectId: string,
  now: Date,
  days: number,
): Promise<SearchSeries> {
  // Both ranges, plus the days the engines lag behind.
  const lookback = {
    start: addDays(utcDay(now), -(2 * days + 14)),
    end: utcDay(now),
  };
  const [google, bing, ai, gscState] = await Promise.all([
    GscHistoryRepository.listDailyTotals(projectId),
    BingRepository.listDays(projectId, lookback),
    GscAiRepository.listDays(projectId, lookback),
    GscHistoryRepository.getSyncState(projectId),
  ]);
  // Google's days end at its newest final day, as on Search Insights and
  // the dashboard's Search panel (resolveInsightRange): a half-reported
  // day is left out, so the numbers agree everywhere.
  const settled = gscState?.settledThrough ?? addDays(utcDay(now), -3);
  return {
    google: google.filter((row) => row.date <= settled),
    bing,
    ai,
  };
}

export type FlowPeriodContext = {
  project: HubProject;
  days: number;
  path: string | null;
  now: Date;
  timeZone: string;
  sitemapPaths: ReadonlySet<string>;
  series: SearchSeries;
  revenueRows: RevenueRow[];
  /** PostHog key events standing in for clicks; null when clicks carry
   *  click_id. */
  keyEvents: KeyEventCount[] | null;
};

function emptyKinds(): Record<CrawlerKind, number> {
  return {
    search_engine: 0,
    ai_search: 0,
    user_fetch: 0,
    training: 0,
    probably_ai: 0,
    other: 0,
  };
}

/** Trials, subscriptions and revenue in the range; active subscriptions at
 *  each provider's last day in it. */
function revenueOf(rows: RevenueRow[], range: Range): FlowPeriod["revenue"] {
  const inside = rows.filter(inRange(range));
  const revenue = new Map<string, number>();
  const lastDay = new Map<string, string>();
  for (const row of inside) {
    revenue.set(row.currency, (revenue.get(row.currency) ?? 0) + row.revenue);
    const last = lastDay.get(row.provider);
    if (!last || row.date > last) lastDay.set(row.provider, row.date);
  }
  const active = inside.filter(
    (row) =>
      lastDay.get(row.provider) === row.date &&
      row.activeSubscriptions !== null,
  );
  return {
    newTrials: sum(inside.map((row) => row.newTrials)),
    newSubscriptions: sum(inside.map((row) => row.newSubscriptions)),
    activeSubscriptions:
      active.length > 0
        ? sum(active.map((row) => row.activeSubscriptions ?? 0))
        : null,
    revenue: [...revenue].map(([currency, amount]) => ({ currency, amount })),
  };
}

async function storesOf(
  ctx: FlowPeriodContext,
  offset: 0 | 1,
): Promise<StoreNumbers[]> {
  const shifted = new Date(ctx.now.getTime() - offset * ctx.days * DAY_MS);
  const overview = await StoresService.getOverview(
    ctx.project.id,
    ctx.days,
    shifted,
  );
  if (!ctx.path) {
    return overview.stores.map((entry) => ({
      id: entry.store,
      pageViews: entry.totals.pageViews,
      downloads: entry.totals.downloads,
    }));
  }
  const out = new Map<StoreNumbers["id"], StoreNumbers>();
  for (const campaign of overview.campaigns) {
    if (campaign.path !== ctx.path) continue;
    const entry = out.get(campaign.store) ?? {
      id: campaign.store,
      pageViews: null,
      downloads: null,
    };
    if (campaign.pageViews !== null)
      entry.pageViews = (entry.pageViews ?? 0) + campaign.pageViews;
    if (campaign.downloads !== null)
      entry.downloads = (entry.downloads ?? 0) + campaign.downloads;
    out.set(campaign.store, entry);
  }
  return [...out.values()];
}

/** One page's sum of a per-URL list (Search Console, Bing). */
function pageSum<T>(
  rows: T[],
  url: (row: T) => string,
  value: (row: T) => number,
  path: string,
  site: string | null,
) {
  return sum(
    rows.filter((row) => pathOnSite(url(row), site) === path).map(value),
  );
}

/** Per page search rows: one page's numbers, or (the site's current
 *  range) which pages Google showed and every page's impressions. */
function searchPages(
  projectId: string,
  perPage: boolean,
  onePage: boolean,
  ranges: Record<"google" | "bing" | "ai", Range | null>,
) {
  const { google, bing, ai } = ranges;
  return Promise.all([
    google && perPage
      ? GscHistoryRepository.aggregatePages(projectId, google, PAGE_LIMIT)
      : Promise.resolve([]),
    bing && perPage
      ? BingRepository.aggregateTerms(projectId, "page", bing, PAGE_LIMIT)
      : Promise.resolve([]),
    ai && onePage
      ? GscAiRepository.listPages(projectId, ai)
      : Promise.resolve([]),
  ]);
}

export async function loadPeriod(
  ctx: FlowPeriodContext,
  offset: 0 | 1,
): Promise<
  FlowPeriod & {
    pagesShown: ReadonlySet<string>;
    /** Per page, for the site's current range only. */
    pages: FlowPageTally | null;
    ranges: Record<
      "crawls" | "visits" | "google" | "bing" | "ai",
      Range | null
    >;
  }
> {
  const { project, path, days, series } = ctx;
  const site = normalizeHost(project.domain);
  const utc = windowOf(utcDay(ctx.now), days, offset);
  const zone = windowOf(zonedDay(ctx.now, ctx.timeZone), days, offset);
  const google = windowFrom(series.google, days, offset);
  // Bing on Google's days when both report, as the Search panel joins them.
  const bing = google ?? windowFrom(series.bing, days, offset);
  const ai = windowFrom(series.ai, days, offset);
  const pages: FlowPageTally | null = !path && offset === 0 ? new Map() : null;
  const from = zonedDayStart(zone.start, ctx.timeZone);
  const to = zonedDayStart(addDays(zone.end, 1), ctx.timeZone);

  const [botRows, crawlRows, visitRows, clickRows, signupRows, stores] =
    await Promise.all([
      CrawlersRepository.botStatusTotals(project.id, utc.start, utc.end),
      CrawlersRepository.pageTotals(project.id, utc.start, utc.end, null),
      TrafficRepository.pagesByChannel(project.id, zone.start, zone.end),
      ctx.keyEvents
        ? Promise.resolve([])
        : TrafficRepository.clickCounts(project.id, from, to),
      TrafficRepository.signupsWithClicks(project.id, from, to),
      storesOf(ctx, offset),
    ]);
  const [googlePages, bingPages, aiPages] = await searchPages(
    project.id,
    path !== null || offset === 0,
    path !== null,
    { google, bing, ai },
  );

  // Crawls: requests on every path, pages read among the site's pages.
  const roles = new Map(
    botRows.map((row) => [row.bot, crawlerKind(row.role, row.operator)]),
  );
  const known = new Set([
    ...ctx.sitemapPaths,
    ...visitRows.map((row) => row.path),
  ]);
  const requests = emptyKinds();
  const read = {
    all: new Set<string>(),
    search: new Set<string>(),
    ai: new Set<string>(),
  };
  for (const row of crawlRows) {
    if (row.operator === MONITORING_OPERATOR || (path && row.path !== path))
      continue;
    const kind = roles.get(row.bot) ?? "other";
    requests[kind] += row.requests;
    if (!known.has(row.path)) continue;
    tallyPage(pages, row.path, "crawls", row.requests);
    read.all.add(row.path);
    if (kind === "search_engine") read.search.add(row.path);
    // AI reads leave out the unconfirmed "probably AI" bots, as the
    // overview's AI reads and the Crawlers screen's AI numbers do.
    if (AI_KINDS.has(kind) && kind !== "probably_ai") read.ai.add(row.path);
  }

  const visits = emptyChannels();
  for (const row of visitRows) {
    if (path && row.path !== path) continue;
    visits[flowChannel(row.channel, row.source)] += row.sessions;
    tallyPage(pages, row.path, "visits", row.sessions);
  }

  const clicks: ChannelCounts = emptyChannels();
  const period = offset === 0 ? "current" : "previous";
  for (const row of ctx.keyEvents ?? []) {
    if (row.period !== period || (path && row.path !== path)) continue;
    clicks[flowChannel(row.channel, row.source)] += row.events;
    tallyPage(pages, row.path, "clicks", row.events);
  }
  for (const row of clickRows) {
    if (path && row.landingPath !== path) continue;
    clicks[flowChannel(row.channel ?? "", row.source ?? "")] += row.clicks;
    tallyPage(pages, row.landingPath, "clicks", row.clicks);
  }

  const signups = emptyChannels();
  for (const row of signupRows) {
    const click = creditedClick(row);
    if (path && click?.landingPath !== path) continue;
    signups[
      click ? flowChannel(click.channel ?? "", click.source ?? "") : "unknown"
    ] += 1;
    tallyPage(pages, click?.landingPath, "signups", 1);
  }
  for (const row of googlePages) {
    tallyPage(
      pages,
      pathOnSite(row.page, site),
      "impressions",
      row.impressions,
    );
  }
  for (const row of bingPages) {
    tallyPage(
      pages,
      pathOnSite(row.term, site),
      "impressions",
      row.impressions,
    );
  }

  const googleDays = series.google.filter(inRange(google));
  return {
    crawl: {
      pages: read.all.size,
      searchPages: read.search.size,
      aiPages: read.ai.size,
      requests,
    },
    search: path
      ? {
          googleImpressions: pageSum(
            googlePages,
            (r) => r.page,
            (r) => r.impressions,
            path,
            site,
          ),
          googleClicks: pageSum(
            googlePages,
            (r) => r.page,
            (r) => r.clicks,
            path,
            site,
          ),
          bingImpressions: pageSum(
            bingPages,
            (r) => r.term,
            (r) => r.impressions,
            path,
            site,
          ),
          bingClicks: pageSum(
            bingPages,
            (r) => r.term,
            (r) => r.clicks,
            path,
            site,
          ),
          aiImpressions: sum(
            aiPages.filter((r) => r.path === path).map((r) => r.impressions),
          ),
        }
      : {
          googleImpressions: sum(googleDays.map((r) => r.impressions)),
          googleClicks: sum(googleDays.map((r) => r.clicks)),
          bingImpressions: sum(
            series.bing.filter(inRange(bing)).map((r) => r.impressions),
          ),
          bingClicks: sum(
            series.bing.filter(inRange(bing)).map((r) => r.clicks),
          ),
          aiImpressions: sum(
            series.ai.filter(inRange(ai)).map((r) => r.impressions),
          ),
        },
    visits,
    clicks,
    signups,
    stores,
    revenue: revenueOf(ctx.revenueRows, utc),
    ranges: { crawls: utc, visits: zone, google, bing, ai },
    pages,
    pagesShown: new Set(
      googlePages
        .filter((row) => row.impressions > 0)
        .map((row) => pathOnSite(row.page, site))
        .filter((value) => value !== null),
    ),
  };
}
