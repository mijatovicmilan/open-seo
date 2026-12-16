import { AnalyticsSourceRepository } from "@/server/features/posthog/repositories/AnalyticsSourceRepository";
import { MONITORING_OPERATOR } from "@/shared/trafficSources";
import type { CrawlerKind } from "@/types/schemas/hub-crawlers";
import type { FlowRange } from "@/types/schemas/hub-flow";
import { AI_CHANNEL } from "@/types/schemas/hub-traffic";
import { CrawlersRepository } from "../crawlers/CrawlersRepository";
import { crawlerKind } from "../crawlers/CrawlersService";
import { addDays, utcDay } from "../hubDb";
import { RevenueRepository } from "../revenue/RevenueRepository";
import { TrafficRepository } from "../traffic/TrafficRepository";
import { zonedDay, zonedDayStart } from "../traffic/zonedDays";
import {
  loadSearchSeries,
  newestDay,
  windowOf,
  type Range,
} from "./flowPeriod";

// Seenly growth hub, dashboard overview (fork feature, see
// FORK-CHANGES.md): the headline numbers day by day, for the overview's
// sparklines and trend chart, over the range and the one before it. Each
// source keeps the days the Flow counts: the analytics zone for visits and
// signups, UTC for crawls and revenue, Search Console's own days ending at
// its newest one.

/** The crawler kinds the overview counts as AI reads (Flow's "from AI
 *  crawlers" share). */
const AI_READ_KINDS: ReadonlySet<CrawlerKind> = new Set([
  "training",
  "ai_search",
  "user_fetch",
]);

export type OverviewSeries = {
  /** The current range's days, oldest first. */
  dates: string[];
  current: number[];
  /** The range before, day by day at the same positions. */
  previous: number[];
  /** Trailing days still being reported (today). */
  partialDays: number;
};

/** Per-day values over the range and the one before it, from a day map. */
function seriesOf(
  current: Range,
  days: number,
  byDay: ReadonlyMap<string, number>,
  partialDays: number,
): OverviewSeries {
  const dates: string[] = [];
  const values: number[] = [];
  const previous: number[] = [];
  for (let index = 0; index < days; index++) {
    const date = addDays(current.start, index);
    dates.push(date);
    values.push(byDay.get(date) ?? 0);
    previous.push(byDay.get(addDays(date, -days)) ?? 0);
  }
  return { dates, current: values, previous, partialDays };
}

function add(map: Map<string, number>, day: string, value: number) {
  map.set(day, (map.get(day) ?? 0) + value);
}

async function getSeries(projectId: string, days: FlowRange, now = new Date()) {
  const analytics = await AnalyticsSourceRepository.get(projectId);
  const timeZone = analytics?.posthogTimeZone ?? "UTC";
  const zone = windowOf(zonedDay(now, timeZone), days, 0);
  const utc = windowOf(utcDay(now), days, 0);
  const zoneFrom = addDays(zone.start, -days);
  const utcFrom = addDays(utc.start, -days);

  const [visitRows, crawlRows, signupRows, revenueRows, search] =
    await Promise.all([
      TrafficRepository.dailyByChannel(projectId, zoneFrom, zone.end),
      CrawlersRepository.dailyTotals(projectId, utcFrom, utc.end),
      TrafficRepository.signupsWithClicks(
        projectId,
        zonedDayStart(zoneFrom, timeZone),
        zonedDayStart(addDays(zone.end, 1), timeZone),
      ),
      RevenueRepository.listSince(projectId, utcFrom),
      loadSearchSeries(projectId, now, days),
    ]);

  const visits = new Map<string, number>();
  const aiVisits = new Map<string, number>();
  for (const row of visitRows) {
    add(visits, row.date, row.sessions);
    if (row.channel === AI_CHANNEL) add(aiVisits, row.date, row.sessions);
  }

  const aiReads = new Map<string, number>();
  for (const row of crawlRows) {
    if (row.operator === MONITORING_OPERATOR) continue;
    if (AI_READ_KINDS.has(crawlerKind(row.role, row.operator))) {
      add(aiReads, row.date, row.requests);
    }
  }

  const signups = new Map<string, number>();
  for (const row of signupRows) {
    add(signups, zonedDay(new Date(row.createdAt), timeZone), 1);
  }

  const paying = new Map<string, number>();
  for (const row of revenueRows) add(paying, row.date, row.newSubscriptions);

  // Search Console's days end at its newest stored day; Bing's clicks and
  // impressions are added on the same dates.
  const clicks = new Map<string, number>();
  const impressions = new Map<string, number>();
  for (const row of [...search.google, ...search.bing]) {
    add(clicks, row.date, row.clicks);
    add(impressions, row.date, row.impressions);
  }
  const searchEnd = newestDay(search.google) ?? newestDay(search.bing);
  const searchRange = searchEnd ? windowOf(searchEnd, days, 0) : null;

  return {
    days,
    timeZone,
    visits: seriesOf(zone, days, visits, 1),
    aiVisits: seriesOf(zone, days, aiVisits, 1),
    aiReads: seriesOf(utc, days, aiReads, 1),
    signups: seriesOf(zone, days, signups, 1),
    paying: seriesOf(utc, days, paying, 0),
    clicks: searchRange ? seriesOf(searchRange, days, clicks, 0) : null,
    impressions: searchRange
      ? seriesOf(searchRange, days, impressions, 0)
      : null,
  };
}

export const OverviewSeriesService = { getSeries } as const;
