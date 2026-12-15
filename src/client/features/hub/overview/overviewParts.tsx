import { Link } from "@tanstack/react-router";
import { ArrowDownIcon, ArrowUpIcon } from "@phosphor-icons/react";
import { cn } from "cn";
import { needHref } from "../hubQueries";
import type { Change, Gap } from "./overviewModel";

// Seenly growth hub, dashboard overview (fork feature, see
// FORK-CHANGES.md): small parts the overview's sections share.

/** A change with its arrow: green or red only for a real change on a
 *  fully covered range, grey otherwise. */
export function Delta({ change }: { change: Change | null }) {
  if (!change) return null;
  const tone =
    change.tone === "good"
      ? "o-up"
      : change.tone === "bad"
        ? "o-down"
        : "o-flat";
  return (
    <span className={cn("o-delta", tone)} title={change.title}>
      {change.direction === "up" ? (
        <ArrowUpIcon aria-hidden />
      ) : change.direction === "down" ? (
        <ArrowDownIcon aria-hidden />
      ) : null}
      <span className="o-sr">{change.title}</span>
      <span aria-hidden>{change.text}</span>
    </span>
  );
}

/** The fix for a missing number: a link to where it is done, or the fix
 *  as text when there is nothing to click. */
export function GapFix({ projectId, gap }: { projectId: string; gap: Gap }) {
  if (!gap.href) return <>{gap.fix}</>;
  return (
    <Link to={needHref(projectId, gap.href)} title={gap.reason}>
      {gap.fix}
    </Link>
  );
}

/** A share as a percent: "38%", "2.9%", "0.53%", "<0.01%". */
export function percentText(share: number): string {
  const value = share * 100;
  if (value === 0) return "0%";
  if (value < 0.01) return "<0.01%";
  if (value < 1) return `${value.toFixed(2)}%`;
  if (value < 10) return `${value.toFixed(1)}%`;
  return `${Math.round(value)}%`;
}
