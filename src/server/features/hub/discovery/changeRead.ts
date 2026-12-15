import { addDays } from "../traffic/zonedDays";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): did a
// change move a page? For a change date it compares the page's daily
// average in the 14 and 28 days before and after against the same-type
// control pages over the same days (a difference in differences), and says
// how sure that read is: how many control pages there are, how many of them
// moved as much on their own (a placebo test), how much data the page has,
// whether the two windows agree, and whether the window after is complete.

/** Day (YYYY-MM-DD) to value. Missing days count as zero. */
export type DaySeries = ReadonlyMap<string, number>;

export const CHANGE_WINDOWS = [14, 28] as const;
/** A window is read only once this many days after the change have data. */
const MIN_DAYS_AFTER = 7;
/** Totals (before plus after) for a medium and a high read. */
const MEDIUM_VOLUME = 20;
const HIGH_VOLUME = 60;

export type ChangeConfidence = "high" | "medium" | "low" | "none";

type Side = {
  /** Daily averages. */
  before: number;
  after: number;
  /** after / before - 1; null when there was nothing before. */
  change: number | null;
};

export type ChangeWindowRead = {
  days: number;
  /** Days after the change with data (fewer than `days` while it runs). */
  daysAfter: number;
  page: Side & { totalBefore: number; totalAfter: number };
  controls: Side;
  /** The page's change beyond what the control pages did:
   *  (1 + page) / (1 + controls) - 1. The page's own change when there are
   *  no controls to compare with. */
  effect: number | null;
  /** Share of control pages that moved at least as much on their own. */
  placebo: number | null;
};

export type ChangeRead = {
  date: string;
  controlCount: number;
  windows: ChangeWindowRead[];
  confidence: ChangeConfidence;
  /** Why the confidence is not higher, in plain words. */
  reasons: string[];
};

function sumDays(series: DaySeries, from: string, to: string): number {
  let total = 0;
  for (let day = from; day <= to; day = addDays(day, 1)) {
    total += series.get(day) ?? 0;
  }
  return total;
}

const ratio = (before: number, after: number) =>
  before > 0 ? after / before - 1 : null;

// Logs make a doubling and a halving equally large moves.
const size = (change: number) => Math.abs(Math.log(Math.max(1 + change, 1e-6)));

function readWindow(
  date: string,
  lastDay: string,
  days: number,
  page: DaySeries,
  controls: readonly DaySeries[],
): ChangeWindowRead | null {
  const end = addDays(date, days - 1);
  const afterTo = end < lastDay ? end : lastDay;
  let daysAfter = 0;
  for (let day = date; day <= afterTo; day = addDays(day, 1)) daysAfter += 1;
  if (daysAfter < MIN_DAYS_AFTER) return null;

  const beforeFrom = addDays(date, -days);
  const beforeTo = addDays(date, -1);
  const side = (series: DaySeries) => {
    const totalBefore = sumDays(series, beforeFrom, beforeTo);
    const totalAfter = sumDays(series, date, afterTo);
    return {
      before: totalBefore / days,
      after: totalAfter / daysAfter,
      totalBefore,
      totalAfter,
    };
  };

  const pageSide = side(page);
  const controlSides = controls.map(side);
  const groupBefore = controlSides.reduce((sum, c) => sum + c.before, 0);
  const groupAfter = controlSides.reduce((sum, c) => sum + c.after, 0);
  const pageChange = ratio(pageSide.before, pageSide.after);
  const controlChange = ratio(groupBefore, groupAfter);
  // Comparable pages that lost everything after leave nothing to divide by.
  const effect =
    pageChange === null || controlChange === -1
      ? null
      : controlChange === null
        ? pageChange
        : (1 + pageChange) / (1 + controlChange) - 1;

  let placebo: number | null = null;
  if (effect !== null) {
    let considered = 0;
    let asLarge = 0;
    for (const control of controlSides) {
      const own = ratio(control.before, control.after);
      const rest = ratio(
        groupBefore - control.before,
        groupAfter - control.after,
      );
      if (own === null || rest === null) continue;
      considered += 1;
      if (size((1 + own) / (1 + rest) - 1) >= size(effect)) asLarge += 1;
    }
    placebo = considered > 0 ? asLarge / considered : null;
  }

  return {
    days,
    daysAfter,
    page: {
      before: pageSide.before,
      after: pageSide.after,
      change: pageChange,
      totalBefore: pageSide.totalBefore,
      totalAfter: pageSide.totalAfter,
    },
    controls: { before: groupBefore, after: groupAfter, change: controlChange },
    effect,
    placebo,
  };
}

const LEVELS: readonly ChangeConfidence[] = ["low", "medium", "high"];

/** The change read for `date`, with data through `lastDay`. */
export function readChange(input: {
  date: string;
  lastDay: string;
  page: DaySeries;
  controls: readonly DaySeries[];
  metric: string;
}): ChangeRead {
  const windows = CHANGE_WINDOWS.map((days) =>
    readWindow(input.date, input.lastDay, days, input.page, input.controls),
  ).filter((read): read is ChangeWindowRead => read !== null);
  const base = {
    date: input.date,
    controlCount: input.controls.length,
    windows,
  };
  const main = windows.at(-1);
  if (!main) {
    return {
      ...base,
      confidence: "none",
      reasons: [`Fewer than ${MIN_DAYS_AFTER} days of data after the change.`],
    };
  }
  if (main.page.totalBefore === 0) {
    return {
      ...base,
      confidence: "none",
      reasons: [`No ${input.metric} before the change, so nothing to compare.`],
    };
  }

  if (main.effect === null) {
    return {
      ...base,
      confidence: "none",
      reasons: [
        `The comparable pages had no ${input.metric} after the change, so there is nothing to measure against.`,
      ],
    };
  }

  let level = 2;
  const reasons: string[] = [];
  const cap = (max: number, reason: string) => {
    if (level > max) level = max;
    reasons.push(reason);
  };
  const controls = input.controls.length;
  if (controls < 3) {
    cap(0, `Only ${controls} comparable page${controls === 1 ? "" : "s"}.`);
  } else if (controls < 5) {
    cap(1, `Only ${controls} comparable pages.`);
  }
  if (main.placebo === null) {
    if (controls >= 3) cap(0, "The comparable pages had no data before.");
  } else if (main.placebo > 0.25) {
    cap(
      0,
      `${Math.round(main.placebo * 100)}% of comparable pages moved as much on their own.`,
    );
  } else if (main.placebo > 0.1) {
    cap(
      1,
      `${Math.round(main.placebo * 100)}% of comparable pages moved as much on their own.`,
    );
  }
  const volume = main.page.totalBefore + main.page.totalAfter;
  if (volume < MEDIUM_VOLUME) {
    cap(0, `Too few ${input.metric} to be sure (${volume} in all).`);
  } else if (volume < HIGH_VOLUME) {
    cap(1, `Too few ${input.metric} to be sure (${volume} in all).`);
  }
  const [short, long] = windows;
  if (
    short &&
    long &&
    short.effect !== null &&
    long.effect !== null &&
    Math.sign(short.effect) !== Math.sign(long.effect)
  ) {
    cap(0, "The 14- and 28-day reads point in different directions.");
  }
  if (main.daysAfter < main.days) {
    cap(
      1,
      `Only ${main.daysAfter} of ${main.days} days after the change so far.`,
    );
  }
  return { ...base, confidence: LEVELS[level] ?? "low", reasons };
}

const signed = (change: number) =>
  `${change >= 0 ? "+" : "−"}${Math.round(Math.abs(change) * 100)}%`;

/** One sentence: what moved, against what, and how sure. */
export function describeChange(read: ChangeRead, metric: string): string {
  const main = read.windows.at(-1);
  if (!main || main.effect === null || main.page.change === null) {
    return `Not enough ${metric} to read this change: ${read.reasons.join(" ")}`;
  }
  const against =
    read.controlCount > 0 && main.controls.change !== null
      ? `, while ${read.controlCount} comparable pages went ${signed(main.controls.change)}`
      : "";
  return `${metric[0]?.toUpperCase()}${metric.slice(1)} went ${signed(main.page.change)} in the ${main.daysAfter} days after against the ${main.days} before${against}: ${signed(main.effect)} beyond them. Confidence: ${read.confidence}.`;
}
