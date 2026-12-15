// Seenly growth hub (fork feature, see FORK-CHANGES.md): a page's change
// read in plain words, shared by the page drawer and the MCP tool: the
// confidence as a level, and counts instead of a percent when the page
// had little before.

export const CHANGE_CONFIDENCE_LABEL = {
  high: "High confidence",
  medium: "Medium confidence",
  low: "Low confidence",
  none: "Not enough data to judge",
} as const;

/** The parts of a change read (server/features/hub/discovery/changeRead)
 *  the sentence uses. */
type ReadText = {
  controlCount: number;
  windows: readonly {
    days: number;
    daysAfter: number;
    effect: number | null;
    page: { change: number | null; totalBefore: number; totalAfter: number };
    controls: { before: number; change: number | null };
  }[];
};

/** Below this many before the change, a percent misleads (2 to 15 is
 *  "+650%"), so the read gives the counts instead. */
const MIN_BASELINE = 20;

const count = (value: number) => Math.round(value).toLocaleString("en-US");
const signed = (change: number) =>
  `${change >= 0 ? "+" : "−"}${Math.round(Math.abs(change) * 100)}%`;

/** One sentence: what moved, against what. The confidence is said apart. */
export function describeChangeRead(read: ReadText, metric: string): string {
  const main = read.windows.at(-1);
  if (!main || main.effect === null || main.page.change === null) {
    return `No read of ${metric} for this change.`;
  }
  const name = `${metric.charAt(0).toUpperCase()}${metric.slice(1)}`;
  if (main.page.totalBefore < MIN_BASELINE) {
    return `${name}: ${count(main.page.totalBefore)} in the ${main.days} days before, ${count(main.page.totalAfter)} in the ${main.daysAfter} days after. Too few before the change for a percent.`;
  }
  const controlsBefore = Math.round(main.controls.before * main.days);
  const against =
    read.controlCount > 0 &&
    main.controls.change !== null &&
    controlsBefore >= MIN_BASELINE
      ? `, while ${read.controlCount} comparable pages went ${signed(main.controls.change)}: ${signed(main.effect)} beyond them`
      : "";
  return `${name} went ${signed(main.page.change)} in the ${main.daysAfter} days after against the ${main.days} before${against}.`;
}
