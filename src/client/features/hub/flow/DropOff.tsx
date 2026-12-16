import { TrendDownIcon } from "@phosphor-icons/react";
import { fmtInt } from "@/client/components/optic";
import type { FlowRange, FlowStepId } from "@/types/schemas/hub-flow";
import { pct, STEP_LABELS, type ViewStep } from "./flowView";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): the sentence
// under the flow naming its biggest drop-off, on Flow and the dashboard.

export function DropOff({
  steps,
  drop,
  days,
}: {
  steps: ViewStep[] | undefined;
  drop: ViewStep | null;
  days: FlowRange;
}) {
  if (!steps) {
    return (
      <p className="o-flow-drop">
        <span className="o-ghost" style={{ width: "min(480px, 80%)" }} />
      </p>
    );
  }
  if (!drop?.toNext || drop.toNext.share === null) {
    const stuck = steps.find((step) => step.empty);
    return (
      <p className="o-flow-drop">
        <TrendDownIcon aria-hidden />
        <span>
          No step has a share to compare yet
          {stuck ? `: ${STEP_LABELS[stuck.id]} is empty first.` : "."}
        </span>
      </p>
    );
  }
  return (
    <p className="o-flow-drop">
      <TrendDownIcon aria-hidden />
      <span>
        The biggest drop-off is after <b>{STEP_LABELS[drop.id]}</b>:{" "}
        {dropText(steps, drop, days)}
      </span>
    </p>
  );
}

/** Steps whose share moving on is a share of the step's own number. */
const OWN_SHARE = new Set<FlowStepId>(["shown", "visited", "clicked"]);

/** "only 0.53% of search impressions became a visit, against 0.8% the 28
 *  days before"; with no share at all, plainly: "none of the 278 search
 *  impressions became a visit yet; 136 visits came from other channels." */
function dropText(steps: ViewStep[], drop: ViewStep, days: FlowRange) {
  const next = drop.toNext;
  if (!next || next.share === null) return "";
  if (next.share > 0) {
    const before = next.previous
      ? `, against ${pct(next.previous)} the ${days} days before`
      : "";
    return `only ${pct(next.share)} ${next.label}${before}.`;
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
  return `${none}${other}.`;
}
