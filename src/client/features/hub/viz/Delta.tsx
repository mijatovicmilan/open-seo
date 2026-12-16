// Seenly growth hub, charts (fork feature, see FORK-CHANGES.md): a change
// against the previous period with its arrow, coloured by whether the
// change is good for this metric. The wording is the hub's one rule
// (flowView.changeOf): the plain difference when the earlier number is
// under 20, otherwise a whole percentage.
import { ArrowDownIcon, ArrowUpIcon } from "@phosphor-icons/react";
import { cn } from "cn";
import { changeOf } from "../flow/flowView";

export type DeltaInput = {
  current: number | null;
  previous: number | null;
  /** Which way is good: "down" for errors, position, churn; "none" keeps
   *  the change grey. */
  better: "up" | "down" | "none";
  /** The previous period is only partly covered: the change stays grey. */
  partial?: boolean;
};

/** The arrow and change; nothing when either number is missing. */
export function Delta({ delta }: { delta: DeltaInput }) {
  const change = changeOf(delta.current, delta.previous, {
    lowerIsBetter: delta.better === "down",
    partial: delta.partial,
  });
  if (!change) return null;
  const tone =
    delta.better === "none" || change.tone === "flat"
      ? "o-flat"
      : change.tone === "good"
        ? "o-up"
        : "o-down";
  return (
    <span className={cn("o-viz-delta", tone)} title={change.title}>
      {change.direction === "up" ? (
        <ArrowUpIcon aria-hidden weight="bold" />
      ) : change.direction === "down" ? (
        <ArrowDownIcon aria-hidden weight="bold" />
      ) : null}
      <span className="o-sr">{change.title}</span>
      <span aria-hidden>{change.text}</span>
    </span>
  );
}
