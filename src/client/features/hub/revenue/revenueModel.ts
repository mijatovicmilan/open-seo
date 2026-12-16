import type { TrendPoint } from "../viz/TrendChart";
import { fmtDay } from "../viz/format";
import type { RevenueDayTotals } from "./revenueSummary";

// Seenly growth hub, area E (fork feature, see FORK-CHANGES.md): the
// Revenue screen's chart points: one metric per day against the same day
// of the span before, and the gains and losses per day or per week.

/** `pick` per day; `previous` is the same position in the span before.
 *  Today is still coming in: dashed. */
export function dayPoints(
  days: RevenueDayTotals[],
  previous: RevenueDayTotals[],
  today: string,
  pick: (day: RevenueDayTotals) => number | null,
): TrendPoint[] {
  return days.map((day, index) => {
    const before = previous[index];
    return {
      date: day.date,
      values: { value: pick(day) },
      previous: before ? pick(before) : null,
      partial: day.date === today,
    };
  });
}

export type GainsBucket = {
  key: string;
  label: string;
  /** New subscriptions that did not start as a trial. */
  direct: number;
  /** New subscriptions that started as a trial. */
  fromTrials: number;
  /** Refunds, as a negative count. */
  refunds: number;
};

/** Per day, or per week (from the first day) when there are more than 31
 *  days, since bars are for a handful of periods. */
export function gainsBuckets(days: RevenueDayTotals[]): GainsBucket[] {
  const size = days.length > 31 ? 7 : 1;
  const buckets: GainsBucket[] = [];
  for (let start = 0; start < days.length; start += size) {
    const slice = days.slice(start, start + size);
    const first = slice[0];
    if (!first) continue;
    const sum = (pick: (day: RevenueDayTotals) => number) =>
      slice.reduce((total, day) => total + pick(day), 0);
    const fromTrials = sum((day) => day.trialConversions ?? 0);
    buckets.push({
      key: first.date,
      label: size === 1 ? fmtDay(first.date) : `Week of ${fmtDay(first.date)}`,
      direct: Math.max(0, sum((day) => day.newSubscriptions) - fromTrials),
      fromTrials,
      refunds: -sum((day) => day.refundCount),
    });
  }
  return buckets;
}
