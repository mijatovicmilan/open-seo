import type { TrendPoint, TrendSeries } from "../viz/TrendChart";
import {
  CHANNEL_COLORS,
  channelLabel,
  OTHER_CHANNEL,
  OTHER_COLOR,
} from "../viz/channels";
import type { TrafficOverview } from "./trafficQueries";

// Seenly growth hub, Traffic (fork feature, see FORK-CHANGES.md): the
// Traffic screen's numbers as the shared charts take them: channel series,
// daily points with the previous period beside them, and totals.

/** A trend chart holds five series at most: the named channels present,
 *  in their fixed order, then "Other" for the rest. */
const MAX_SERIES = 5;

/** A series key safe inside an SVG id (the chart names its gradients by
 *  key): "AI Assistant" → "AI_Assistant". */
const seriesKey = (channel: string) => channel.replace(/[^A-Za-z0-9]+/g, "_");

export function channelSeries(overview: TrafficOverview): TrendSeries[] {
  const present = new Set(
    overview.channels.filter((row) => row.sessions > 0).map((r) => r.channel),
  );
  const named = CHANNEL_COLORS.filter((entry) => present.has(entry.channel));
  const hasOther =
    [...present].some((channel) => !named.some((n) => n.channel === channel)) ||
    named.length > MAX_SERIES;
  const room = hasOther ? MAX_SERIES - 1 : MAX_SERIES;
  return [
    ...named.slice(0, room).map((entry) => ({
      key: seriesKey(entry.channel),
      label: channelLabel(entry.channel),
      color: entry.color,
    })),
    ...(hasOther
      ? [{ key: OTHER_CHANNEL, label: "Other", color: OTHER_COLOR }]
      : []),
  ];
}

const total = (sessions: Record<string, number>) =>
  Object.values(sessions).reduce((sum, value) => sum + value, 0);

/** The last day is today, still counting. */
const partialAt = (index: number, length: number) => index === length - 1;

/** Sessions per day by channel, stacked, with the previous period's total
 *  at the same position. `gaps`: a day without visits has no mix, so it
 *  is left empty rather than drawn as 0% (the shares view). */
export function channelPoints(
  overview: TrafficOverview,
  series: TrendSeries[],
  gaps = false,
): TrendPoint[] {
  const keys = new Set(series.map((s) => s.key));
  return overview.daily.map((day, index) => {
    const values: Record<string, number> = {};
    for (const s of series) values[s.key] = 0;
    for (const [channel, sessions] of Object.entries(day.sessions)) {
      const key = keys.has(seriesKey(channel))
        ? seriesKey(channel)
        : OTHER_CHANNEL;
      values[key] = (values[key] ?? 0) + sessions;
    }
    const before = overview.previousDaily[index];
    const empty = gaps && total(day.sessions) === 0;
    return {
      date: day.date,
      values: empty
        ? Object.fromEntries(series.map((s) => [s.key, null]))
        : values,
      previous: before ? total(before.sessions) : null,
      partial: partialAt(index, overview.daily.length),
    };
  });
}

/** One number per day as a one-series trend, with its previous day. */
export function singlePoints(
  key: string,
  current: Array<{ date: string; value: number | null }>,
  previous: Array<number | null>,
): TrendPoint[] {
  return current.map((day, index) => ({
    date: day.date,
    values: { [key]: day.value },
    previous: previous[index] ?? null,
    partial: partialAt(index, current.length),
  }));
}

/** One channel's sessions per day, and the previous period's. */
export function channelDays(overview: TrafficOverview, channel: string) {
  return {
    current: overview.daily.map((day) => ({
      date: day.date,
      value: day.sessions[channel] ?? 0,
    })),
    previous: overview.previousDaily.map((day) => day.sessions[channel] ?? 0),
  };
}

/** Sessions in the range and the one before, for one channel or all. */
export function sessionTotals(
  overview: TrafficOverview,
  channel: string | null,
) {
  const rows = channel
    ? overview.channels.filter((row) => row.channel === channel)
    : overview.channels;
  return {
    current: rows.reduce((sum, row) => sum + row.sessions, 0),
    previous: rows.reduce((sum, row) => sum + row.previous, 0),
  };
}

/** The previous range starts before the first stored visit, so its
 *  numbers are short and the change reads high. */
export function previousIsPartial(overview: TrafficOverview): boolean {
  return !overview.firstDate || overview.firstDate > overview.previous.start;
}
