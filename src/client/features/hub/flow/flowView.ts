import type {
  FlowGroup,
  FlowStepId,
  FlowViewChannel,
} from "@/types/schemas/hub-flow";
import type { FlowStep } from "./flowQueries";

// Seenly growth hub, Flow (fork feature, see FORK-CHANGES.md): the steps
// as the channel switch shows them, the biggest drop-off, and the number
// formats the screen and the drawer strip share.

export const CHANNEL_OPTIONS: { value: FlowViewChannel; label: string }[] = [
  { value: "all", label: "All" },
  { value: "ai", label: "AI" },
  { value: "google", label: "Google" },
  { value: "bing", label: "Bing" },
  { value: "direct", label: "Direct" },
  { value: "other", label: "Other" },
];

const CHANNEL_NAMES: Record<FlowGroup, string> = {
  ai: "AI assistants",
  google: "Google",
  bing: "Bing",
  direct: "Direct",
  other: "Other channels",
};

/** A step as one channel shows it. `split` is false when the step has no
 *  number per channel, so it shows every channel's. `nextNote` says why
 *  the share moving on has no number, when that is worth saying. */
export const STEP_LABELS: Record<FlowStepId, string> = {
  found: "Found",
  indexed: "Indexed",
  shown: "Shown",
  visited: "Visited",
  clicked: "Clicked",
  signed_up: "Signed up",
  store: "Store",
  paying: "Paying",
};

export type ViewStep = FlowStep & { split: boolean; nextNote?: string };

const ratio = (part: number | null, whole: number | null) =>
  part === null || whole === null || whole <= 0 ? null : part / whole;

const NEXT: Partial<Record<FlowStepId, FlowStepId>> = {
  shown: "visited",
  visited: "clicked",
  clicked: "signed_up",
};

/** A step with no number per channel shows every channel's. */
const whole = (step: FlowStep): ViewStep => ({ ...step, split: false });

const ENGINE_METRIC: Partial<Record<FlowGroup, string>> = {
  google: "google_impressions",
  bing: "bing_impressions",
};

export function viewSteps(
  steps: FlowStep[],
  channel: FlowViewChannel,
): ViewStep[] {
  if (channel === "all") return steps.map((step) => ({ ...step, split: true }));
  const byId = new Map(steps.map((step) => [step.id, step]));
  const count = (id: FlowStepId | undefined, when: "current" | "previous") => {
    const split = id ? byId.get(id)?.byChannel : null;
    return split ? split[when][channel] : null;
  };

  return steps.map((step): ViewStep => {
    if (step.empty) return { ...step, split: true };
    const next = NEXT[step.id];
    if (step.id === "shown") {
      const key = ENGINE_METRIC[channel];
      const engine = key
        ? step.metrics.find((metric) => metric.key === key)
        : undefined;
      if (!engine || engine.value === null) return whole(step);
      const name = CHANNEL_NAMES[channel];
      return {
        ...step,
        split: true,
        unit: `${name} search impressions`,
        value: engine.value,
        previous: engine.previous,
        toNext: step.toNext && {
          label: `of ${name} impressions became a ${name} visit`,
          share: ratio(count(next, "current"), engine.value),
          previous: ratio(count(next, "previous"), engine.previous),
        },
      };
    }
    if (!step.byChannel) return whole(step);
    const value = step.byChannel.current[channel];
    const previous = step.byChannel.previous[channel];
    return {
      ...step,
      split: true,
      unit: `${step.unit} · ${CHANNEL_NAMES[channel]}`,
      value,
      previous,
      // A share the whole flow has no number for stays empty; the share
      // that leads to payments is not split by channel.
      toNext: step.toNext && {
        ...step.toNext,
        ...(next
          ? {
              share:
                step.toNext.share === null
                  ? null
                  : ratio(count(next, "current"), value),
              previous:
                step.toNext.previous === null
                  ? null
                  : ratio(count(next, "previous"), previous),
            }
          : { share: null, previous: null }),
      },
      ...(next ? {} : { nextNote: "Payments are not split by channel" }),
    };
  });
}

/** The step whose share moving on is the smallest: where the flow loses
 *  the most. Only steps with a share for the channel count. */
export function biggestDropOff(steps: ViewStep[]): ViewStep | null {
  let lowest: ViewStep | null = null;
  for (const step of steps) {
    const share = step.toNext?.share;
    if (!step.split || share == null) continue;
    if (!lowest || share < (lowest.toNext?.share ?? Infinity)) lowest = step;
  }
  return lowest;
}

/** "36.5%", "0.53%", "150%". */
export function pct(share: number): string {
  const value = share * 100;
  if (value === 0) return "0%";
  if (value < 1) return `${value.toFixed(2)}%`;
  if (value < 100) return `${value.toFixed(1)}%`;
  return `${Math.round(value)}%`;
}

export type Change = {
  direction: "up" | "down" | "flat";
  text: string;
  /** Good or bad only for a real change on a fully covered range. */
  tone: "good" | "bad" | "flat";
  title: string;
};

const intFormat = new Intl.NumberFormat("en-US");

/** How every hub screen words the rule below, in a footnote or a help. */
export const CHANGE_RULE =
  "the difference when the earlier number is under 20, otherwise the percentage";

/** A change against the range before: the plain difference when the
 *  earlier number is under 20 (a percentage of a tiny number misleads),
 *  otherwise a whole-number percentage. The Flow screen, the drawer strip
 *  and the dashboard overview all read it. `partial`: the range before is
 *  only partly covered, so no tone. */
export function changeOf(
  value: number | null,
  previous: number | null,
  options: { lowerIsBetter?: boolean; partial?: boolean } = {},
): Change | null {
  if (value === null || previous === null) return null;
  const diff = value - previous;
  const was = intFormat.format(previous);
  const partialNote = options.partial
    ? " The range before is only partly covered, so the change reads high."
    : "";
  if (diff === 0) {
    return {
      direction: "flat",
      text: "Same",
      tone: "flat",
      // No change to explain, so no caveat about the range before.
      title: `Same as the range before (${was}).`,
    };
  }
  const direction = diff > 0 ? "up" : "down";
  const better = options.lowerIsBetter ? diff < 0 : diff > 0;
  const percent = Math.round(Math.abs((diff / previous) * 100));
  const text =
    previous < 20
      ? `${diff > 0 ? "+" : "−"}${intFormat.format(Math.abs(diff))}`
      : percent < 1
        ? "<1%"
        : `${intFormat.format(percent)}%`;
  return {
    direction,
    text,
    tone: options.partial ? "flat" : better ? "good" : "bad",
    title: `${direction === "up" ? "Up" : "Down"} ${text} from ${was} the range before.${partialNote}`,
  };
}
