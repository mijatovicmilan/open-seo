import { Link } from "@tanstack/react-router";
import { ArrowDownIcon, ArrowUpIcon } from "@phosphor-icons/react";
import { cn } from "cn";
import { needHref } from "../hubQueries";
import type { Change } from "../flow/flowView";
import type { Gap } from "./overviewModel";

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
