import { fmtInt } from "@/client/components/optic";
import { FLOW_STEPS, type FlowStepId } from "@/types/schemas/hub-flow";
import { pct, STEP_LABELS, type ViewStep } from "./flowView";

// Seenly growth hub, Flow (fork feature, see FORK-CHANGES.md): the stages
// as bars. Which unit each stage counts (pages, impressions, visits,
// people), the conversion into a stage, and the biggest drop in words, for
// the Flow screen and the dashboard's strip.

export type StageUnit = "pages" | "impressions" | "visits" | "people";

export const STAGE_UNIT: Record<FlowStepId, StageUnit> = {
  found: "pages",
  indexed: "pages",
  shown: "impressions",
  visited: "visits",
  clicked: "visits",
  signed_up: "people",
  store: "people",
  paying: "people",
};

export const UNIT_LABEL: Record<StageUnit, string> = {
  pages: "Pages",
  impressions: "Impressions",
  visits: "Visits",
  people: "People",
};

/** The stage a stage's conversion comes from. Store sits beside the
 *  path (its own share is product page views to downloads), so Paying
 *  converts from Signed up. */
const FROM: Partial<Record<FlowStepId, FlowStepId | null>> = {
  store: null,
  paying: "signed_up",
};

/** The stage this one converts from, or null (the first, and Store). */
export function fromStage(steps: ViewStep[], index: number): ViewStep | null {
  const step = steps[index];
  if (!step) return null;
  const id = step.id in FROM ? FROM[step.id] : FLOW_STEPS[index - 1];
  return steps.find((entry) => entry.id === id) ?? null;
}

export type Conversion = {
  /** 0..1 (can pass 1 when the stages count different things). */
  share: number;
  previous: number | null;
  label: string;
  /** The two stages count different units: a ratio, not tracked people. */
  ratio: boolean;
  /** The stage whose share this is (the biggest drop names it). */
  from: FlowStepId;
};

/** The share that moved on into this stage, or null when either side has
 *  no number (an empty stage: "—"). Store's is its own page views to
 *  downloads. */
export function conversionInto(
  steps: ViewStep[],
  index: number,
): Conversion | null {
  const step = steps[index];
  if (!step || step.empty) return null;
  const from = step.id === "store" ? step : fromStage(steps, index);
  if (!from || from.empty) return null;
  const next = from.toNext;
  if (!next || next.share === null) return null;
  return {
    share: next.share,
    previous: next.previous,
    label: next.label,
    ratio: STAGE_UNIT[from.id] !== STAGE_UNIT[step.id],
    from: from.id,
  };
}

/** Steps whose share moving on is a share of the step's own number. */
const OWN_SHARE = new Set<FlowStepId>(["shown", "visited", "clicked"]);

/** "0.53% of search impressions became a visit (0.8% before)"; with no
 *  share at all, plainly: "none of the 278 search impressions became a
 *  visit yet; 137 visits came from other channels". */
export function dropText(steps: ViewStep[], drop: ViewStep): string {
  const next = drop.toNext;
  if (!next || next.share === null) return "";
  if (next.share > 0) {
    const before =
      next.previous !== null ? ` (${pct(next.previous)} before)` : "";
    return `${pct(next.share)} ${next.label}${before}`;
  }
  const what = next.label.replace(/^of /, "");
  const none =
    what === next.label
      ? `no ${next.label} yet`
      : OWN_SHARE.has(drop.id) && drop.value !== null
        ? `none of the ${fmtInt(drop.value)} ${what} yet`
        : `none of the ${what} yet`;
  const visited = steps.find((step) => step.id === "visited");
  const other =
    drop.id === "shown" && visited?.value
      ? `; ${fmtInt(visited.value)} ${visited.value === 1 ? "visit" : "visits"} came from other channels`
      : "";
  return `${none}${other}`;
}

/** The two stages either side of a drop: "Shown" → "Visited". */
export function dropPair(drop: ViewStep): [string, string] {
  if (drop.id === "store") return ["Store page views", "Downloads"];
  if (drop.id === "signed_up") return ["Signed up", "Paying"];
  const next = FLOW_STEPS[FLOW_STEPS.indexOf(drop.id) + 1];
  return [STEP_LABELS[drop.id], next ? STEP_LABELS[next] : ""];
}

/** The unit under the number, in a word or two; the full one is in the
 *  title. */
const SHORT_UNIT: Record<FlowStepId, string> = {
  found: "pages read",
  indexed: "pages indexed",
  shown: "impressions",
  visited: "visits",
  clicked: "clicks",
  signed_up: "accounts",
  store: "downloads",
  paying: "new subs",
};

export function shortUnit(step: ViewStep): string {
  return step.fallback ? "key events" : SHORT_UNIT[step.id];
}
