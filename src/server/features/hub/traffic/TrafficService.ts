import { sort } from "remeda";
import { AnalyticsSourceRepository } from "@/server/features/posthog/repositories/AnalyticsSourceRepository";
import { operatorLabel } from "@/shared/trafficSources";
import { AI_CHANNEL, type TrafficRange } from "@/types/schemas/hub-traffic";
import { attributeSignups } from "./attribution";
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

async function getOverview(projectId: string, days: TrafficRange) {
  const analytics = await AnalyticsSourceRepository.get(projectId);
  const timeZone = analytics?.posthogTimeZone ?? "UTC";
  const end = zonedDay(new Date(), timeZone);
  const start = addDays(end, -(days - 1));
  const from = zonedDayStart(start, timeZone);
  const to = zonedDayStart(addDays(end, 1), timeZone);

  const [daily, pageRows, aiRows, clickRows, signupRows] = await Promise.all([
    TrafficRepository.dailyByChannel(projectId, start, end),
    TrafficRepository.pagesByChannel(projectId, start, end),
    TrafficRepository.sourcesInChannel(projectId, AI_CHANNEL, start, end),
    TrafficRepository.clickCounts(projectId, from, to),
    TrafficRepository.signupsWithClicks(projectId, from, to),
  ]);

  const channelTotals = new Map<string, number>();
  const byDay = new Map<string, Record<string, number>>();
  for (const row of daily) {
    channelTotals.set(
      row.channel,
      (channelTotals.get(row.channel) ?? 0) + row.sessions,
    );
    const day = byDay.get(row.date) ?? {};
    day[row.channel] = (day[row.channel] ?? 0) + row.sessions;
    byDay.set(row.date, day);
  }
  const channels = sort(
    [...channelTotals].map(([channel, sessions]) => ({ channel, sessions })),
    (a, b) => b.sessions - a.sessions,
  );

  const dates: string[] = [];
  for (let day = start; day <= end; day = addDays(day, 1)) dates.push(day);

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

  return {
    start,
    end,
    timeZone,
    channels,
    daily: dates.map((date) => ({ date, sessions: byDay.get(date) ?? {} })),
    aiSources: sort(
      aiRows.map((row) => ({
        source: row.source,
        label: row.source ? operatorLabel(row.source) : "Other assistants",
        sessions: row.sessions,
      })),
      (a, b) => b.sessions - a.sessions,
    ),
    pages: allPages.slice(0, PAGE_LIMIT),
    pageCount: allPages.length,
    signups: attributeSignups(signupRows, clickRows),
  };
}

/** The Attribution card's live status over the last 28 days, in the
 *  PostHog project's time zone: whether site clicks carry a click_id,
 *  whether the app sends account_created with one, and the key events
 *  that stand in for clicks until then. */
async function getAttribution(projectId: string) {
  const analytics = await AnalyticsSourceRepository.get(projectId);
  const timeZone = analytics?.posthogTimeZone ?? "UTC";
  const end = zonedDay(new Date(), timeZone);
  const start = addDays(end, -(ATTRIBUTION_DAYS - 1));
  const counts = await TrafficRepository.attributionCounts(
    projectId,
    zonedDayStart(start, timeZone),
    zonedDayStart(addDays(end, 1), timeZone),
  );
  return {
    days: ATTRIBUTION_DAYS,
    ...counts,
    keyEvents: analytics?.keyEvents ?? [],
  };
}

export const TrafficService = { getOverview, getAttribution } as const;
