import { sort } from "remeda";
import { GscHistoryRepository } from "@/server/features/gsc-history/repositories/GscHistoryRepository";
import { AnalyticsSourceRepository } from "@/server/features/posthog/repositories/AnalyticsSourceRepository";
import { HUB_CONNECTOR_IDS, type HubConnectorId } from "@/shared/hubConnectors";
import { normalizeHost, normalizePath } from "@/shared/hubPath";
import { MONITORING_OPERATOR } from "@/shared/trafficSources";
import { AI_READ_KINDS, type CrawlerKind } from "@/types/schemas/hub-crawlers";
import {
  DISCOVERY_FILTERS,
  matchesFilter,
  type DiscoveryFilter,
} from "@/types/schemas/hub-discovery";
import { AI_CHANNEL } from "@/types/schemas/hub-traffic";
import { hubConnector } from "../connectors";
import { CrawlersRepository } from "../crawlers/CrawlersRepository";
import { crawlerKind } from "../crawlers/CrawlersService";
import { addDays, settledSearchEnd, utcDay, utcDaysBefore } from "../hubDb";
import { GscAiRepository } from "../index/GscAiRepository";
import { IndexService } from "../index/IndexService";
import {
  notIndexedReason,
  type BingState,
  type GoogleState,
  type NotMeantToRank,
} from "../index/pageStatus";
import { HubConnectorService } from "../services/HubConnectorService";
import { StoresService } from "../stores/StoresService";
import { attributeSignups } from "../traffic/attribution";
import { TrafficRepository } from "../traffic/TrafficRepository";
import { zonedDay, zonedDayStart } from "../traffic/zonedDays";
import type { HubProject } from "../types";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): one row
// per page, joined from every connected source for a range of days: the
// site's pages (sitemap and URL Inspection) plus every page visited in the
// range. Each area answers through its own service or repository; this
// only joins them by path. Each source keeps its own day: UTC for crawls
// and stores, Pacific for Search Console, the analytics zone for visits.

const SEARCH_PAGE_LIMIT = 5_000;

export const AI_KINDS = AI_READ_KINDS;

export const VISIT_GROUPS = [
  "ai",
  "google",
  "bing",
  "direct",
  "other",
] as const;
export type VisitGroup = (typeof VISIT_GROUPS)[number];

/** AI assistants, Google, Bing (by the registry's operator), direct, the
 *  rest. */
export function visitGroup(channel: string, source: string): VisitGroup {
  if (channel === AI_CHANNEL) return "ai";
  if (source === "google") return "google";
  if (source === "microsoft") return "bing";
  if (channel === "Direct") return "direct";
  return "other";
}

/** An annotation's source by name: "Sentry" for "sentry"; a source that
 *  is no connector keeps its id. */
export function annotationSource(source: string): string {
  const id = HUB_CONNECTOR_IDS.find((known) => known === source);
  return id ? hubConnector(id).label : source;
}

/** The page's path when `url` is on the project's site. */
export function pathOnSite(url: string, site: string | null): string | null {
  let host: string | null;
  try {
    host = normalizeHost(new URL(url).hostname);
  } catch {
    return null;
  }
  if (site && host !== site) return null;
  return normalizePath(url);
}

export type DiscoveryPage = {
  path: string;
  url: string;
  inSitemap: boolean;
  google: GoogleState;
  /** Why Google does not index a page that should rank, and the fix. */
  googleReason: { key: string; label: string; fix: string } | null;
  notMeantToRank: NotMeantToRank | null;
  inspectionLink: string | null;
  bing: BingState;
  crawl: {
    total: number;
    ai: number;
    search: number;
    other: number;
    /** 4xx and 5xx answers. */
    errors: number;
    bots: { bot: string; kind: CrawlerKind; requests: number; bad: number }[];
  };
  search: { clicks: number; impressions: number };
  aiImpressions: number;
  visits: Record<VisitGroup, number> & { total: number };
  /** CTA clicks and signups with first-page (landing) and last-page
   *  (clicked on) credit. */
  cta: {
    clicksFirst: number;
    clicksLast: number;
    signupsFirst: number;
    signupsLast: number;
  };
  /** Store listing views and downloads of campaigns that name the page. */
  store: { pageViews: number; downloads: number } | null;
};

/** The columns' sources: which are connected. */
export type DiscoverySources = Record<
  | "sitemap"
  | "crawlers"
  | "inspection"
  | "bing"
  | "search"
  | "ai"
  | "traffic"
  | "stores",
  boolean
>;

const SOURCE_CONNECTORS: Record<
  Exclude<keyof DiscoverySources, "search">,
  HubConnectorId[]
> = {
  sitemap: ["sitemap"],
  crawlers: ["cloudflare"],
  inspection: ["url_inspection"],
  bing: ["bing_index"],
  ai: ["gsc_ai"],
  traffic: ["posthog_traffic"],
  stores: ["app_store", "google_play"],
};

export type FreshnessSource = {
  id: string;
  label: string;
  lastSuccessAt: string | null;
  dataThrough: string | null;
  /** The source's latest run failed. */
  failing: boolean;
};

export type DiscoveryFreshness = {
  /** The source synced longest ago, among those that ever synced: one
   *  that never did adds nothing to the view, so it can't make it stale. */
  stalest: FreshnessSource | null;
  sources: FreshnessSource[];
};

/** Which sources are connected, and how fresh each one is. */
export async function loadSources(project: HubProject, now: Date) {
  const [all, gscState, gscBounds] = await Promise.all([
    HubConnectorService.getSources(project.id, project.organizationId),
    GscHistoryRepository.getSyncState(project.id),
    GscHistoryRepository.getHistoryBounds(project.id),
  ]);
  const live = (key: keyof typeof SOURCE_CONNECTORS) =>
    all.filter(
      (source) =>
        SOURCE_CONNECTORS[key].includes(source.id) && source.connected,
    );
  const sources: DiscoverySources = {
    sitemap: live("sitemap").length > 0,
    crawlers: live("crawlers").length > 0,
    inspection: live("inspection").length > 0,
    bing: live("bing").length > 0,
    search: gscBounds.newest !== null,
    ai: live("ai").length > 0,
    traffic: live("traffic").length > 0,
    stores: live("stores").length > 0,
  };
  const ids = new Set(Object.values(SOURCE_CONNECTORS).flat());
  const fresh: FreshnessSource[] = all
    .filter((source) => ids.has(source.id) && source.connected)
    .map((source) => ({
      id: source.id,
      label: source.label,
      lastSuccessAt: source.lastSuccessAt,
      dataThrough: source.dataThrough,
      failing: source.lastRun?.status === "error",
    }));
  if (sources.search) {
    fresh.push({
      id: "search_console",
      label: "Search Console",
      lastSuccessAt: gscState?.lastSuccessAt ?? null,
      dataThrough: gscBounds.newest,
      failing: Boolean(gscState?.lastError),
    });
  }
  const freshness: DiscoveryFreshness = {
    stalest:
      sort(
        fresh.filter((source) => source.lastSuccessAt),
        (a, b) => (a.lastSuccessAt ?? "").localeCompare(b.lastSuccessAt ?? ""),
      )[0] ?? null,
    sources: fresh,
  };
  return {
    sources,
    freshness,
    /** Search Console's last counted day, as on Flow and the breakdowns. */
    searchThrough: settledSearchEnd(
      gscBounds.newest,
      gscState?.settledThrough,
      now,
    ),
  };
}

const emptyVisits = (): DiscoveryPage["visits"] => ({
  ai: 0,
  google: 0,
  bing: 0,
  direct: 0,
  other: 0,
  total: 0,
});

/** Every page's joined row for the `days` up to `now`. */
export async function loadPages(project: HubProject, days: number, now: Date) {
  const site = normalizeHost(project.domain);
  const analytics = await AnalyticsSourceRepository.get(project.id);
  const timeZone = analytics?.posthogTimeZone ?? "UTC";
  const zoneEnd = zonedDay(now, timeZone);
  const zoneStart = addDays(zoneEnd, -(days - 1));
  const utcFrom = utcDaysBefore(now, days - 1);
  const utcTo = utcDay(now);

  const context = await loadSources(project, now);
  const searchEnd = context.searchThrough;
  const [
    index,
    botRoles,
    crawlRows,
    crawlersDataFrom,
    searchRows,
    aiRows,
    visitRows,
  ] = await Promise.all([
    IndexService.getOverview(project.id, now),
    CrawlersRepository.botStatusTotals(project.id, utcFrom, utcTo),
    CrawlersRepository.pageTotals(project.id, utcFrom, utcTo, null),
    CrawlersRepository.firstDate(project.id),
    searchEnd
      ? GscHistoryRepository.aggregatePages(
          project.id,
          { start: addDays(searchEnd, -(days - 1)), end: searchEnd },
          SEARCH_PAGE_LIMIT,
        )
      : Promise.resolve([]),
    GscAiRepository.listPages(project.id, { start: utcFrom, end: utcTo }),
    TrafficRepository.pagesByChannel(project.id, zoneStart, zoneEnd),
  ]);
  const from = zonedDayStart(zoneStart, timeZone);
  const to = zonedDayStart(addDays(zoneEnd, 1), timeZone);
  const [clickRows, signupRows, stores] = await Promise.all([
    TrafficRepository.clickCounts(project.id, from, to),
    TrafficRepository.signupsWithClicks(project.id, from, to),
    context.sources.stores
      ? StoresService.getOverview(project.id, days, now)
      : Promise.resolve(null),
  ]);

  const rows = new Map<string, DiscoveryPage>();
  const pageFor = (path: string): DiscoveryPage => {
    const found = rows.get(path);
    if (found) return found;
    const made: DiscoveryPage = {
      path,
      url: site ? `https://${site}${path}` : path,
      inSitemap: false,
      google: "unknown",
      googleReason: null,
      notMeantToRank: null,
      inspectionLink: null,
      bing: "unknown",
      crawl: { total: 0, ai: 0, search: 0, other: 0, errors: 0, bots: [] },
      search: { clicks: 0, impressions: 0 },
      aiImpressions: 0,
      visits: emptyVisits(),
      cta: { clicksFirst: 0, clicksLast: 0, signupsFirst: 0, signupsLast: 0 },
      store: null,
    };
    rows.set(path, made);
    return made;
  };

  for (const entry of index.pages) {
    Object.assign(pageFor(entry.path), {
      url: entry.url,
      inSitemap: entry.inSitemap,
      google: entry.google,
      googleReason: entry.reason ? notIndexedReason(entry.coverageState) : null,
      notMeantToRank: entry.notMeantToRank,
      inspectionLink: entry.inspectionLink,
      bing: entry.bing,
    });
  }
  for (const row of visitRows) {
    const visits = pageFor(row.path).visits;
    visits[visitGroup(row.channel, row.source)] += row.sessions;
    visits.total += row.sessions;
  }

  // Crawls, search and AI numbers fill in rows; they add none (bots probe
  // paths that are not pages). Uptime monitors are no crawlers.
  const roles = new Map(
    botRoles.map((row) => [row.bot, crawlerKind(row.role, row.operator)]),
  );
  for (const row of crawlRows) {
    const page = rows.get(row.path);
    if (!page || row.operator === MONITORING_OPERATOR) continue;
    const kind = roles.get(row.bot) ?? "other";
    const bad =
      row.statusClass === "4xx" || row.statusClass === "5xx" ? row.requests : 0;
    page.crawl.total += row.requests;
    page.crawl.errors += bad;
    if (AI_KINDS.has(kind)) page.crawl.ai += row.requests;
    else if (kind === "search_engine") page.crawl.search += row.requests;
    else page.crawl.other += row.requests;
    const bot = page.crawl.bots.find((entry) => entry.bot === row.bot);
    if (bot) {
      bot.requests += row.requests;
      bot.bad += bad;
    } else {
      page.crawl.bots.push({ bot: row.bot, kind, requests: row.requests, bad });
    }
  }
  for (const row of searchRows) {
    const path = pathOnSite(row.page, site);
    const page = path ? rows.get(path) : undefined;
    if (!page) continue;
    page.search.clicks += row.clicks;
    page.search.impressions += row.impressions;
  }
  for (const row of aiRows) {
    const page = rows.get(row.path);
    if (page) page.aiImpressions += row.impressions;
  }

  const signups = attributeSignups(signupRows, clickRows);
  for (const credit of ["first", "last"] as const) {
    for (const row of signups.byPage[credit]) {
      const page = row.key ? rows.get(row.key) : undefined;
      if (!page) continue;
      if (credit === "first") {
        page.cta.clicksFirst += row.clicks;
        page.cta.signupsFirst += row.signups;
      } else {
        page.cta.clicksLast += row.clicks;
        page.cta.signupsLast += row.signups;
      }
    }
  }
  for (const campaign of stores?.campaigns ?? []) {
    const page = campaign.path ? rows.get(campaign.path) : undefined;
    if (!page) continue;
    page.store ??= { pageViews: 0, downloads: 0 };
    page.store.pageViews += campaign.pageViews ?? 0;
    page.store.downloads += campaign.downloads ?? 0;
  }

  const pages = sort(
    [...rows.values()].map((page) => ({
      ...page,
      crawl: {
        ...page.crawl,
        bots: sort(page.crawl.bots, (a, b) => b.requests - a.requests).slice(
          0,
          6,
        ),
      },
    })),
    (a, b) =>
      b.visits.total - a.visits.total ||
      b.search.clicks - a.search.clicks ||
      b.crawl.total - a.crawl.total ||
      a.path.localeCompare(b.path),
  );
  const counts: Partial<Record<DiscoveryFilter, number>> = {};
  for (const filter of DISCOVERY_FILTERS) {
    counts[filter] = pages.filter((page) => matchesFilter(page, filter)).length;
  }

  return {
    range: {
      days,
      visits: { start: zoneStart, end: zoneEnd, timeZone },
      crawls: { start: utcFrom, end: utcTo },
      search: searchEnd
        ? { start: addDays(searchEnd, -(days - 1)), end: searchEnd }
        : null,
    },
    sources: context.sources,
    freshness: context.freshness,
    searchThrough: context.searchThrough,
    /** The first UTC day with crawler data: Cloudflare backfills a new
     *  zone over a few runs, so a range may start before it. */
    crawlersDataFrom,
    counts,
    pages,
  };
}
