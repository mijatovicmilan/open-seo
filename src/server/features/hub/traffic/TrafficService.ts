import { sort } from "remeda";
import { AnalyticsSourceRepository } from "@/server/features/posthog/repositories/AnalyticsSourceRepository";
import { operatorLabel } from "@/shared/trafficSources";
import {
  AI_CHANNEL,
  UNKNOWN_CHANNEL,
  type TrafficRange,
} from "@/types/schemas/hub-traffic";
import { attributeSignups, creditedClick } from "./attribution";
import { BreakdownsRepository } from "../breakdowns/BreakdownsRepository";
import { TrafficDetailRepository } from "./TrafficDetailRepository";
import { TrafficRepository } from "./TrafficRepository";
import { addDays } from "../hubDb";
import { zonedDay, zonedDayStart } from "./zonedDays";

// Seenly growth hub, Traffic (fork feature, see FORK-CHANGES.md): what the
// Traffic screen shows for a range of days ending today, in the PostHog
// project's time zone.

/** The Attribution card's range, the dashboard's. */
const ATTRIBUTION_DAYS = 28;

/** Pages listed on the screen, busiest first. */
const PAGE_LIMIT = 500;

/** Per-day totals for `dates`, 0 where nothing was stored. */
function perDay<T extends { date: string }>(
  dates: string[],
  rows: T[],
  pick: (row: T) => number,
) {
  const byDate = new Map<string, number>();
  for (const row of rows) {
    byDate.set(row.date, (byDate.get(row.date) ?? 0) + pick(row));
  }
  return dates.map((date) => byDate.get(date) ?? 0);
}

type DayVisits = { date: string; sessions: number; visitors: number };

/** Sessions and visitors on each of `dates`, 0 where nothing was stored. */
function visitsPerDay(dates: string[], rows: DayVisits[]): DayVisits[] {
  const sessions = perDay(dates, rows, (row) => row.sessions);
  const visitors = perDay(dates, rows, (row) => row.visitors);
  return dates.map((date, index) => ({
    date,
    sessions: sessions[index] ?? 0,
    visitors: visitors[index] ?? 0,
  }));
}

function daysFrom(start: string, end: string) {
  const dates: string[] = [];
  for (let day = start; day <= end; day = addDays(day, 1)) dates.push(day);
  return dates;
}

type DimTotal = { dimension: string; value: string; sessions: number };

/** One breakdown dimension's values with their current and previous
 *  sessions, busiest first. */
function dimRows(current: DimTotal[], previous: DimTotal[], dimension: string) {
  const rows = new Map<
    string,
    { key: string; sessions: number; previous: number }
  >();
  const add = (row: DimTotal, field: "sessions" | "previous") => {
    if (row.dimension !== dimension) return;
    const entry = rows.get(row.value) ?? {
      key: row.value,
      sessions: 0,
      previous: 0,
    };
    entry[field] += row.sessions;
    rows.set(row.value, entry);
  };
  for (const row of current) add(row, "sessions");
  for (const row of previous) add(row, "previous");
  return sort(
    [...rows.values()].filter((row) => row.sessions > 0),
    (a, b) => b.sessions - a.sessions || a.key.localeCompare(b.key),
  );
}

type ChannelSessions = { channel: string; sessions: number };

/** A country's channels with their current and previous sessions, busiest
 *  first. */
function countryChannelRows(
  current: ChannelSessions[],
  previous: ChannelSessions[],
) {
  const rows = new Map<
    string,
    { channel: string; sessions: number; previous: number }
  >();
  const add = (row: ChannelSessions, field: "sessions" | "previous") => {
    const entry = rows.get(row.channel) ?? {
      channel: row.channel,
      sessions: 0,
      previous: 0,
    };
    entry[field] += row.sessions;
    rows.set(row.channel, entry);
  };
  for (const row of current) add(row, "sessions");
  for (const row of previous) add(row, "previous");
  return sort(
    [...rows.values()],
    (a, b) => b.sessions - a.sessions || b.previous - a.previous,
  );
}

/** The Traffic screen for the `days` ending today, and the `days` before
 *  them for the changes. `country` (ISO-2) adds that country's visits per
 *  day and channel; nothing else is stored per country. `channel` narrows
 *  the visitors, referrers, utm_source values, the country's days, the
 *  signups and the CTA clicks to that channel; the rest comes per channel
 *  anyway. */
async function getOverview(
  projectId: string,
  days: TrafficRange,
  country: string | null = null,
  channel: string | null = null,
) {
  const analytics = await AnalyticsSourceRepository.get(projectId);
  const timeZone = analytics?.posthogTimeZone ?? "UTC";
  const end = zonedDay(new Date(), timeZone);
  const start = addDays(end, -(days - 1));
  const prevEnd = addDays(start, -1);
  const prevStart = addDays(prevEnd, -(days - 1));
  const from = zonedDayStart(start, timeZone);
  const to = zonedDayStart(addDays(end, 1), timeZone);

  const [
    daily,
    prevDaily,
    pageRows,
    sourceRows,
    clickRows,
    signupRows,
    placements,
    visitorDays,
    prevVisitorDays,
    dimsNow,
    dimsBefore,
    countryDays,
    prevCountryDays,
    countryChannels,
    prevCountryChannels,
    firstDate,
    firstDimDate,
  ] = await Promise.all([
    TrafficRepository.dailyByChannel(projectId, start, end),
    TrafficRepository.dailyByChannel(projectId, prevStart, prevEnd),
    TrafficRepository.pagesByChannel(projectId, start, end),
    TrafficDetailRepository.sourcesByChannel(projectId, start, end),
    TrafficRepository.clickCounts(projectId, from, to),
    TrafficRepository.signupsWithClicks(projectId, from, to),
    TrafficDetailRepository.placementClicks(projectId, from, to, channel),
    // Device is one row per session, like every dimension: its visitors
    // per day are the day's visitors.
    TrafficDetailRepository.dimDaily(
      projectId,
      { dimension: "device", value: null, channel },
      start,
      end,
    ),
    TrafficDetailRepository.dimDaily(
      projectId,
      { dimension: "device", value: null, channel },
      prevStart,
      prevEnd,
    ),
    BreakdownsRepository.sumTrafficDims(projectId, { start, end }, channel),
    BreakdownsRepository.sumTrafficDims(
      projectId,
      { start: prevStart, end: prevEnd },
      channel,
    ),
    country
      ? TrafficDetailRepository.dimDaily(
          projectId,
          { dimension: "country", value: country, channel },
          start,
          end,
        )
      : [],
    country
      ? TrafficDetailRepository.dimDaily(
          projectId,
          { dimension: "country", value: country, channel },
          prevStart,
          prevEnd,
        )
      : [],
    country
      ? TrafficDetailRepository.dimChannels(
          projectId,
          "country",
          country,
          start,
          end,
        )
      : [],
    country
      ? TrafficDetailRepository.dimChannels(
          projectId,
          "country",
          country,
          prevStart,
          prevEnd,
        )
      : [],
    TrafficRepository.firstDate(projectId),
    BreakdownsRepository.firstTrafficDimDate(projectId),
  ]);

  const dates = daysFrom(start, end);
  const prevDates = daysFrom(prevStart, prevEnd);

  const channelTotals = new Map<
    string,
    { sessions: number; previous: number }
  >();
  const byDay = new Map<string, Record<string, number>>();
  for (const row of daily) {
    const total = channelTotals.get(row.channel) ?? {
      sessions: 0,
      previous: 0,
    };
    total.sessions += row.sessions;
    channelTotals.set(row.channel, total);
    const day = byDay.get(row.date) ?? {};
    day[row.channel] = (day[row.channel] ?? 0) + row.sessions;
    byDay.set(row.date, day);
  }
  const prevByDay = new Map<string, Record<string, number>>();
  for (const row of prevDaily) {
    const total = channelTotals.get(row.channel) ?? {
      sessions: 0,
      previous: 0,
    };
    total.previous += row.sessions;
    channelTotals.set(row.channel, total);
    const day = prevByDay.get(row.date) ?? {};
    day[row.channel] = (day[row.channel] ?? 0) + row.sessions;
    prevByDay.set(row.date, day);
  }
  const channels = sort(
    [...channelTotals].map(([name, totals]) => ({
      channel: name,
      ...totals,
    })),
    (a, b) => b.sessions - a.sessions || b.previous - a.previous,
  );

  const pages = new Map<
    string,
    { path: string; sessions: number; channels: Record<string, number> }
  >();
  for (const row of pageRows) {
    const page = pages.get(row.path) ?? {
      path: row.path,
      sessions: 0,
      channels: {},
    };
    page.sessions += row.sessions;
    page.channels[row.channel] =
      (page.channels[row.channel] ?? 0) + row.sessions;
    pages.set(row.path, page);
  }
  const allPages = sort(
    [...pages.values()],
    (a, b) => b.sessions - a.sessions || a.path.localeCompare(b.path),
  );

  const sources = sort(
    sourceRows
      .filter((row) => row.source)
      .map((row) => ({ ...row, label: operatorLabel(row.source) })),
    (a, b) => b.sessions - a.sessions,
  );
  const hasDims = firstDimDate !== null;
  const visitors = perDay(dates, visitorDays, (row) => row.visitors);
  const prevVisitors = perDay(
    prevDates,
    prevVisitorDays,
    (row) => row.visitors,
  );

  const ofChannel = (value: string | null) =>
    channel === null || (value || UNKNOWN_CHANNEL) === channel;

  return {
    start,
    end,
    timeZone,
    /** The channel the visitors, referrers, signups and clicks are
     *  narrowed to. */
    channel,
    previous: { start: prevStart, end: prevEnd },
    /** The first stored day of visits: a previous range before it reads
     *  as empty rather than as fewer visits. */
    firstDate,
    channels,
    daily: dates.map((date, index) => ({
      date,
      sessions: byDay.get(date) ?? {},
      visitors: hasDims ? (visitors[index] ?? 0) : null,
    })),
    /** The previous range's days, in the same order as `daily`. */
    previousDaily: prevDates.map((date, index) => ({
      date,
      sessions: prevByDay.get(date) ?? {},
      visitors: hasDims ? (prevVisitors[index] ?? 0) : null,
    })),
    aiSources: sort(
      sourceRows
        .filter((row) => row.channel === AI_CHANNEL)
        .map((row) => ({
          source: row.source,
          label: row.source ? operatorLabel(row.source) : "Other assistants",
          sessions: row.sessions,
        })),
      (a, b) => b.sessions - a.sessions,
    ),
    /** Sessions per channel and known source (AI assistants, search
     *  engines), for the Sources card. */
    sources,
    /** Entry referring domains ("" direct) and utm_source values, from
     *  the breakdowns; empty until they have synced. */
    referrers: dimRows(dimsNow, dimsBefore, "referrer"),
    utmSources: dimRows(dimsNow, dimsBefore, "utm_source"),
    pages: allPages.slice(0, PAGE_LIMIT),
    pageCount: allPages.length,
    placements: sort(placements, (a, b) => b.clicks - a.clicks),
    country: country
      ? {
          code: country,
          daily: visitsPerDay(dates, countryDays),
          previousDaily: visitsPerDay(prevDates, prevCountryDays),
          /** The country's sessions per channel, of every channel. */
          channels: countryChannelRows(countryChannels, prevCountryChannels),
        }
      : null,
    signups: attributeSignups(
      signupRows.filter((row) =>
        ofChannel(creditedClick(row)?.channel ?? null),
      ),
      clickRows.filter((row) => ofChannel(row.channel)),
    ),
  };
}

/** Apply the same seven-day credit rule as Acquisition, returning only totals. */
async function getAttribution(projectId: string) {
  const analytics = await AnalyticsSourceRepository.get(projectId);
  const timeZone = analytics?.posthogTimeZone ?? "UTC";
  const end = zonedDay(new Date(), timeZone);
  const start = addDays(end, -(ATTRIBUTION_DAYS - 1));
  const from = zonedDayStart(start, timeZone);
  const to = zonedDayStart(addDays(end, 1), timeZone);
  const [signupRows, clickRows] = await Promise.all([
    TrafficRepository.signupsWithClicks(projectId, from, to),
    TrafficRepository.clickCounts(projectId, from, to),
  ]);
  const { signups, clicks, matched, unmatched, noClickId } = attributeSignups(
    signupRows,
    clickRows,
  );
  return {
    days: ATTRIBUTION_DAYS,
    signups,
    clicks,
    matched,
    unmatched,
    noClickId,
    keyEvents: analytics?.keyEvents ?? [],
  };
}

export const TrafficService = { getOverview, getAttribution } as const;
