import type { TrendPoint } from "../viz/TrendChart";
import {
  rate,
  type StoreMetricKey,
  type StoreSummaryData,
  type StoresOverview,
} from "./storesQueries";

// Seenly growth hub, Stores (fork feature, see FORK-CHANGES.md): the Stores
// screen's sums and chart points. The chart ends on the newest day any
// store has reported; days some store has not reported yet (Apple is a day
// or two behind) are drawn dashed, as unfinished.

const DAY = 86_400_000;

export function eachDay(from: string, to: string): string[] {
  const days: string[] = [];
  for (
    let at = Date.parse(`${from}T00:00:00Z`);
    at <= Date.parse(`${to}T00:00:00Z`);
    at += DAY
  ) {
    days.push(new Date(at).toISOString().slice(0, 10));
  }
  return days;
}

/** The sum over stores; null when no store reports the metric. */
export function sumOf(
  stores: StoreSummaryData[],
  pick: (store: StoreSummaryData) => number | null,
): number | null {
  const values = stores.map(pick).filter((value) => value !== null);
  return values.length > 0 ? values.reduce((a, b) => a + b, 0) : null;
}

type Daily = StoreSummaryData["daily"];

function dayValue(
  daily: Daily,
  date: string,
  key: StoreMetricKey,
): number | null {
  const day = daily.find((entry) => entry.date === date);
  return day ? day[key] : null;
}

function reported(store: StoreSummaryData, date: string): boolean {
  return date <= store.dataThrough;
}

/** One series per store (keyed by store id) of `key` per day, and the
 *  previous span's total at the same position. */
/** The range's days up to the newest one a store has reported. */
function shownDays(
  overview: StoresOverview,
  stores: StoreSummaryData[],
): string[] {
  const newest = stores.reduce(
    (latest, store) =>
      store.dataThrough > latest ? store.dataThrough : latest,
    "",
  );
  return eachDay(overview.from, overview.to).filter((date) => date <= newest);
}

export function metricPoints(
  overview: StoresOverview,
  stores: StoreSummaryData[],
  key: StoreMetricKey,
): TrendPoint[] {
  const previousDays = eachDay(overview.previousFrom, overview.from);
  return shownDays(overview, stores).map((date, index) => {
    const values: Record<string, number | null> = {};
    for (const store of stores) {
      // A store that has not reported the day yet counts nothing so far.
      values[store.store] = reported(store, date)
        ? (dayValue(store.daily, date, key) ?? 0)
        : 0;
    }
    const before = previousDays[index];
    return {
      date,
      values,
      partial: stores.some((store) => !reported(store, date)),
      previous: before
        ? sumOf(stores, (store) =>
            store.previousDaily.length > 0
              ? (dayValue(store.previousDaily, before, key) ?? 0)
              : null,
          )
        : null,
    };
  });
}

/** A store's own conversion per day: `part` per `whole`. */
export function ratePoints(
  overview: StoresOverview,
  store: StoreSummaryData,
  whole: StoreMetricKey,
): TrendPoint[] {
  const previousDays = eachDay(overview.previousFrom, overview.from);
  return shownDays(overview, [store]).map((date, index) => {
    const before = previousDays[index];
    return {
      date,
      values: {
        [store.store]: reported(store, date)
          ? rate(
              dayValue(store.daily, date, "downloads"),
              dayValue(store.daily, date, whole),
            )
          : null,
      },
      previous:
        before && reported(store, date)
          ? rate(
              dayValue(store.previousDaily, before, "downloads"),
              dayValue(store.previousDaily, before, whole),
            )
          : null,
    };
  });
}

/** Oldest first: each day's value summed over the series, for a tile's sparkline. */
export function sparkOf(points: TrendPoint[]): number[] {
  return points.flatMap((point) => {
    const values = Object.values(point.values).filter((v) => v !== null);
    return values.length > 0 ? [values.reduce((a, b) => a + b, 0)] : [];
  });
}
