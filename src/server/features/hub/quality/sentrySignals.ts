import { sortBy } from "remeda";
import { utcDay } from "../hubDb";
import type { SentryIssue } from "./sentryApi";

// Seenly growth hub, area F (Quality): what the Sentry sync marks on the
// charts besides single issues and releases.

/** Error events per UTC day, summed over the issues' daily buckets. */
export function dailyEvents(
  issues: readonly SentryIssue[],
): { date: string; events: number }[] {
  const byDay = new Map<string, number>();
  for (const issue of issues) {
    for (const [seconds, events] of issue.stats?.["14d"] ?? []) {
      const date = utcDay(new Date(seconds * 1000));
      byDay.set(date, (byDay.get(date) ?? 0) + events);
    }
  }
  return sortBy(
    [...byDay].map(([date, events]) => ({ date, events })),
    (day) => day.date,
  );
}

// A spike: at least this many events, and at least SPIKE_FACTOR times the
// median of the BASELINE_DAYS before it.
const MIN_SPIKE_EVENTS = 20;
const SPIKE_FACTOR = 3;
const BASELINE_DAYS = 7;

function median(values: number[]): number {
  const sorted = sortBy(values, (value) => value);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? (sorted[mid] ?? 0)
    : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

/** Days with far more errors than the week before them. Needs a full
 *  week of history before the first day it judges. */
export function errorSpikes(
  daily: readonly { date: string; events: number }[],
): { date: string; events: number; usual: number }[] {
  const spikes: { date: string; events: number; usual: number }[] = [];
  for (let i = BASELINE_DAYS; i < daily.length; i += 1) {
    const day = daily[i];
    if (!day || day.events < MIN_SPIKE_EVENTS) continue;
    const usual = median(
      daily.slice(i - BASELINE_DAYS, i).map((entry) => entry.events),
    );
    if (day.events >= SPIKE_FACTOR * Math.max(usual, 1)) {
      spikes.push({ date: day.date, events: day.events, usual });
    }
  }
  return spikes;
}

/** "1.0.21+18" as is; a 40-character commit hash cut to 7. */
export function releaseLabel(version: string): string {
  return /^[0-9a-f]{40}$/i.test(version) ? version.slice(0, 7) : version;
}
