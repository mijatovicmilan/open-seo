import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { btnClass, fmtInt } from "@/client/components/optic";
import { LoadError } from "@/client/features/settings/optic/layout";
import type { FlowRange, FlowStepId } from "@/types/schemas/hub-flow";
import { flowOptions, type FlowStep } from "./flowQueries";
import { changeOf } from "./flowView";

// Seenly growth hub, Flow (fork feature, see FORK-CHANGES.md): one page's
// flow as a strip at the top of the Discovery drawer: crawler requests,
// Google's index state, impressions, and the sessions that landed on it
// with their clicks and signups, each against the range before. Holds its
// height while it loads.

const CELLS: { id: FlowStepId; label: string }[] = [
  { id: "found", label: "Crawled" },
  { id: "indexed", label: "Google" },
  { id: "shown", label: "Impressions" },
  { id: "visited", label: "Visits" },
  { id: "clicked", label: "Clicks" },
  { id: "signed_up", label: "Signups" },
];

/** Google's state in the chips' words; a page not meant to rank says why
 *  ("Utility page") rather than "Not indexed". */
function indexText(step: FlowStep, notMeantToRank: string | null): string {
  if (notMeantToRank) return notMeantToRank;
  const unchecked = step.metrics.find((m) => m.key === "not_inspected");
  if (unchecked?.value) return "Not checked";
  return step.value ? "Indexed" : "Not indexed";
}

function Cell({
  label,
  step,
  notMeantToRank,
}: {
  label: string;
  step: FlowStep | undefined;
  notMeantToRank: string | null;
}) {
  if (!step) {
    return (
      <div className="o-flow-cell">
        <dt>{label}</dt>
        <dd>
          <span className="o-ghost" style={{ width: 40, height: 16 }} />
        </dd>
        <dd className="o-flow-cell-chg">
          <span className="o-ghost" style={{ width: 32 }} />
        </dd>
      </div>
    );
  }
  const { empty } = step;
  const change =
    step.id === "indexed"
      ? null
      : changeOf(step.value, step.previous, { partial: step.partial });
  return (
    <div className="o-flow-cell" title={empty ? empty.reason : step.unit}>
      <dt>{step.id === "clicked" && step.fallback ? "Key events" : label}</dt>
      <dd className={empty ? "o-nil" : undefined}>
        {empty
          ? "–"
          : step.id === "indexed"
            ? indexText(step, notMeantToRank)
            : fmtInt(step.value)}
      </dd>
      <dd className="o-flow-cell-chg">
        {empty ? (
          <span className="o-nil">No data</span>
        ) : step.id === "indexed" ? (
          <span className="o-nil">Today</span>
        ) : change && change.direction !== "flat" ? (
          <>
            <span
              className="o-flow-delta"
              data-tone={change.tone}
              title={change.title}
            >
              {change.direction === "up" ? "↑" : "↓"} {change.text}
            </span>
            {step.partial ? <span className="o-nil"> · partial</span> : null}
          </>
        ) : (
          <span className="o-nil">Same</span>
        )}
      </dd>
    </div>
  );
}

export function PageFlowStrip({
  projectId,
  days,
  path,
  notMeantToRank,
}: {
  projectId: string;
  days: FlowRange;
  path: string;
  /** "Utility page" and the like, when the page is not meant to rank. */
  notMeantToRank: string | null;
}) {
  const query = useQuery(flowOptions(projectId, days, path));
  const result = query.data;
  if (query.isError && !result) {
    return (
      <section className="px-6 pt-4">
        <LoadError
          error={query.error}
          fallback="The page's flow could not be loaded."
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      </section>
    );
  }
  if (result && !result.ok) {
    return (
      <section className="px-6 pt-4">
        <LoadError fallback={result.message} />
      </section>
    );
  }
  const steps = new Map(result?.value.steps.map((step) => [step.id, step]));
  return (
    <section
      className="o-flow-strip-wrap px-6 pt-4"
      aria-busy={result ? undefined : true}
    >
      <div className="flex h-8 items-center justify-between gap-2">
        <h3 className="o-sub-title m-0">
          Flow
          <span className="o-hint ml-2">
            last {days} days, change against the {days} before
          </span>
        </h3>
        <Link
          to="/p/$projectId/flow"
          params={{ projectId }}
          search={days === 28 ? {} : { days }}
          className={btnClass("quiet", "sm")}
        >
          Site flow
        </Link>
      </div>
      <dl className="o-flow-strip">
        {CELLS.map((cell) => (
          <Cell
            key={cell.id}
            label={cell.label}
            step={result ? steps.get(cell.id) : undefined}
            notMeantToRank={notMeantToRank}
          />
        ))}
      </dl>
    </section>
  );
}
