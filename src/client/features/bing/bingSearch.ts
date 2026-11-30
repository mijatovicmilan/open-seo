import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { MetricKey } from "@/client/features/gsc-history/searchSeries";
import type { Insights } from "@/client/features/gsc-history/types";
import { getBingSearch } from "@/serverFunctions/bing";

// Fork addition (FORK-CHANGES.md): Bing Webmaster Tools on Search Insights
// and the dashboard. Google's stored history sets the period; Bing's numbers
// for it are joined in ("all"), or replace Google's ("bing"). Clicks and
// impressions add up across engines; position never does.

export type SearchEngine = "all" | "google" | "bing";
export type BingSearch = NonNullable<Awaited<ReturnType<typeof getBingSearch>>>;
export type BingTerm = BingSearch["queries"][number];

/** Chart and card names in the combined view, where Bing has lines too. */
export const COMBINED_CHART_NAMES: Partial<Record<MetricKey, string>> = {
  clicks: "Google clicks",
  impressions: "Google impressions",
  ctr: "Google CTR",
  position: "Google position",
};
export const COMBINED_CARD_NAMES: Partial<Record<MetricKey, string>> = {
  ctr: "Google CTR",
  position: "Google position",
};
/** Bing reports no site-wide position. */
export const BING_CARDS: MetricKey[] = ["clicks", "impressions", "ctr"];

/** A filter Bing can't apply (Bing's numbers are site-wide) is on. */
export function hasFilterBingLacks(filter: {
  page?: string;
  query?: string;
  section?: string;
  country?: string;
  device?: string;
}) {
  return [
    filter.page,
    filter.query,
    filter.section,
    filter.country,
    filter.device,
  ].some(Boolean);
}

export function useBingSearch(projectId: string, insights: Insights | null) {
  const period = insights?.period;
  const request = period
    ? {
        projectId,
        current: period.current,
        previous: period.previous,
        chart: { start: period.current.start, end: period.chartEnd },
      }
    : null;
  const query = useQuery({
    queryKey: ["bingSearch", request],
    queryFn: () => (request ? getBingSearch({ data: request }) : null),
    enabled: Boolean(request),
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
  });
  return query.data ?? null;
}

/** Google's lines plus Bing's beside clicks and impressions. */
export function withBingLines(metrics: MetricKey[]): MetricKey[] {
  return metrics.flatMap((key): MetricKey[] =>
    key === "clicks"
      ? ["clicks", "bingClicks"]
      : key === "impressions"
        ? ["impressions", "bingImpressions"]
        : [key],
  );
}

const count = (value: number) => value.toLocaleString("en-US");

function addTotals(
  google: Insights["totals"],
  bing: BingSearch["totals"],
): Insights["totals"] {
  return {
    ...google,
    clicks: google.clicks + bing.clicks,
    impressions: google.impressions + bing.impressions,
  };
}

/** Bing has no site-wide position. */
const bingTotals = (value: BingSearch["totals"]) => ({ ...value, position: 0 });

/** Clicks and impressions of both engines added up, with the split shown
 *  under each card. CTR and position stay Google's. */
export function combinedTotals(insights: Insights, bing: BingSearch) {
  return {
    totals: addTotals(insights.totals, bing.totals),
    prevTotals:
      insights.prevTotals && bing.prevTotals
        ? addTotals(insights.prevTotals, bing.prevTotals)
        : null,
    breakdown: {
      clicks: `Google ${count(insights.totals.clicks)} · Bing ${count(bing.totals.clicks)}`,
      impressions: `Google ${count(insights.totals.impressions)} · Bing ${count(bing.totals.impressions)}`,
    },
  };
}

function dayLookup(bing: BingSearch) {
  const byDate = new Map(bing.days.map((day) => [day.date, day]));
  const first = bing.firstDataDay;
  const last = bing.days.at(-1)?.date;
  // A day Bing has no row for is zero between its first data and its last
  // reported day, unknown before and after (Bing reports a day or two late).
  return (date: string) =>
    byDate.get(date) ??
    (first && last && date >= first && date <= last
      ? { clicks: 0, impressions: 0 }
      : null);
}

/** The series with Bing's clicks and impressions on each day, for the
 *  combined chart. */
export function withBingSeries(insights: Insights, bing: BingSearch): Insights {
  const lookup = dayLookup(bing);
  const joined = (date: string) => {
    const day = lookup(date);
    return {
      bingClicks: day?.clicks ?? null,
      bingImpressions: day?.impressions ?? null,
    };
  };
  return {
    ...insights,
    series: insights.series.map((day) => ({
      ...day,
      ...joined(day.date),
      compare: day.compare
        ? { ...day.compare, ...joined(day.compare.date) }
        : null,
    })),
  };
}

/** The period as Bing saw it: Google's dates, Bing's numbers. Google's own
 *  markers (new pages) are left off; manual notes stay. */
export function asBingInsights(insights: Insights, bing: BingSearch): Insights {
  const lookup = dayLookup(bing);
  const lastDay = bing.days.at(-1)?.date;
  const numbers = (date: string) => {
    const day = lookup(date) ?? { clicks: 0, impressions: 0 };
    return {
      clicks: day.clicks,
      impressions: day.impressions,
      ctr: day.impressions > 0 ? day.clicks / day.impressions : null,
      position: null,
    };
  };
  return {
    ...insights,
    totals: bingTotals(bing.totals),
    prevTotals: bing.prevTotals ? bingTotals(bing.prevTotals) : null,
    firstDataDay: bing.firstDataDay,
    annotations: insights.annotations.filter(
      (note) => note.kind !== "first_seen",
    ),
    // The chart ends on the last day Bing reported.
    series: insights.series
      .filter((day) => !lastDay || day.date <= lastDay)
      .map((day) => ({
        ...day,
        ...numbers(day.date),
        partial: false,
        compare: day.compare
          ? { ...day.compare, ...numbers(day.compare.date) }
          : null,
      })),
  };
}
