import { Link } from "@tanstack/react-router";
import { CaretRightIcon, TrendDownIcon } from "@phosphor-icons/react";
import { cn } from "cn";
import { btnClass, fmtInt, Panel, PanelHead } from "@/client/components/optic";
import { Ghost } from "@/client/features/dashboard/parts";
import { FLOW_STEPS } from "@/types/schemas/hub-flow";
import type { Flow } from "../flow/flowQueries";
import { biggestDropOff, pct, STEP_LABELS, viewSteps } from "../flow/flowView";
import { conversionInto, dropPair, dropText } from "../flow/stageModel";
import { fmtCount } from "../viz/format";

// Seenly growth hub, dashboard overview (fork feature, see
// FORK-CHANGES.md): the flow in one strip. Each stage's number and the
// share that moved on into it, the biggest drop named once; the changes
// are the tiles' and the Flow screen's, so the strip leaves them out.

export function FlowStrip({
  projectId,
  flow,
}: {
  projectId: string;
  flow: Flow | null;
}) {
  const steps = flow ? viewSteps(flow.steps, "all") : null;
  const drop = steps ? biggestDropOff(steps) : null;
  const [from, to] = drop ? dropPair(drop) : ["", ""];
  return (
    <Panel className="o-ovw-strip" labelledBy="hub-flow-strip">
      <PanelHead
        id="hub-flow-strip"
        title="Flow"
        actions={
          projectId ? (
            <Link
              to="/p/$projectId/flow"
              params={{ projectId }}
              className={btnClass("quiet", "sm")}
            >
              Open Flow
              <CaretRightIcon aria-hidden />
            </Link>
          ) : null
        }
      />
      <ol className="o-ovw-stages" aria-busy={steps ? undefined : true}>
        {FLOW_STEPS.map((id, index) => {
          const step = steps?.[index];
          const into = steps && index > 0 ? conversionInto(steps, index) : null;
          return (
            <li
              key={id}
              className="o-ovw-stage"
              data-empty={step?.empty ? "" : undefined}
            >
              <span className="o-ovw-stage-name">{STEP_LABELS[id]}</span>
              <span
                className="o-ovw-stage-v"
                title={
                  step?.value != null
                    ? `${fmtInt(step.value)} ${step.unit}`
                    : step?.empty?.reason
                }
              >
                {!step ? (
                  <Ghost width={36} height={14} />
                ) : step.empty || step.value === null ? (
                  <span className="o-nil">—</span>
                ) : (
                  fmtCount(step.value)
                )}
              </span>
              <span
                className={cn(
                  "o-ovw-conv",
                  // A ratio across units is never good or bad.
                  drop && into?.from === drop.id && !into.ratio && "o-bad",
                )}
                title={
                  into
                    ? `${pct(into.share)} ${into.label}${into.ratio ? ". A ratio between different units, not people moving on." : ""}`
                    : undefined
                }
              >
                {index === 0 || !steps ? null : into ? (
                  <>
                    {into.ratio ? null : <CaretRightIcon aria-hidden />}
                    {pct(into.share)}
                  </>
                ) : (
                  "—"
                )}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="o-ovw-drop">
        {!steps ? (
          <Ghost width="min(420px, 70%)" height={8} />
        ) : drop ? (
          <>
            <TrendDownIcon aria-hidden />
            <span>
              <b>
                Biggest drop: {from} → {to}
              </b>
              <span className="o-ovw-drop-text">
                {" "}
                · {dropText(steps, drop)}
              </span>
            </span>
          </>
        ) : (
          <span>No stage has a share to compare yet.</span>
        )}
      </p>
    </Panel>
  );
}
