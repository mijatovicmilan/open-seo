import { CaretRightIcon, FunnelSimpleIcon } from "@phosphor-icons/react";
import { fmtCompact, fmtInt } from "@/client/components/optic";
import { Link } from "@tanstack/react-router";
import {
  DashPanel,
  Ghost,
  PanelError,
} from "@/client/features/dashboard/parts";
import { FLOW_STEPS } from "@/types/schemas/hub-flow";
import { DropOff } from "../flow/DropOff";
import { StepTags } from "../flow/FlowFunnel";
import type { Flow } from "../flow/flowQueries";
import {
  biggestDropOff,
  changeOf,
  pct,
  viewSteps,
  type ViewStep,
} from "../flow/flowView";
import { Delta, GapFix } from "./overviewParts";
import { OVERVIEW_DAYS } from "./overviewQueries";

// Seenly growth hub, dashboard overview (fork feature, see
// FORK-CHANGES.md): the eight steps from found to paying, compact: each
// step's number and change, and the share that moves on to the next. An
// empty step shows why instead of a zero, and the biggest drop-off is named
// as on the Flow screen (same steps, tags, change rule and sentence). The
// Flow screen has the rest.

const icon = <FunnelSimpleIcon className="o-dash-src-ic" aria-hidden />;

function StepCell({
  projectId,
  step,
  last,
  drop,
}: {
  projectId: string;
  step: ViewStep;
  last: boolean;
  drop: boolean;
}) {
  const next = step.toNext;
  return (
    <li className="o-hub-step">
      <span className="o-hub-step-label">
        <span className="truncate">{step.label}</span>
        <StepTags step={step} drop={drop} />
      </span>
      <span className="o-hub-step-v">
        {step.value === null ? (
          <span className="o-v o-nil">–</span>
        ) : (
          <>
            <span className="o-v" title={`${fmtInt(step.value)} ${step.unit}`}>
              {fmtCompact(step.value)}
            </span>
            <Delta
              change={changeOf(step.value, step.previous, {
                partial: step.partial,
              })}
            />
          </>
        )}
      </span>
      <span className="o-hub-line o-hub-wrap-line">
        {step.empty ? step.empty.reason : step.unit}
      </span>
      {/* An empty step's fix, or the share that moves on; the last step
          has no next one, its row still holds the height. */}
      <span className="o-hub-step-next">
        {step.empty ? (
          <span className="o-hub-of o-hub-fix">
            <GapFix projectId={projectId} gap={step.empty} />
          </span>
        ) : !last && next?.share != null ? (
          <>
            <CaretRightIcon aria-hidden />
            <span className="o-hub-of">
              <b>{pct(next.share)}</b> {next.label}
            </span>
          </>
        ) : null}
      </span>
    </li>
  );
}

function GhostCell() {
  return (
    <li className="o-hub-step" aria-hidden>
      <span className="o-hub-step-label o-hub-ghost-line">
        <Ghost width={48} height={6} />
      </span>
      <span className="o-hub-step-v o-hub-ghost-line">
        <Ghost width={44} height={14} />
      </span>
      <span className="o-hub-line o-hub-wrap-line o-hub-ghost-line">
        <Ghost width="80%" height={6} />
      </span>
      <span className="o-hub-step-next o-hub-ghost-line">
        <Ghost width={96} height={6} />
      </span>
    </li>
  );
}

export function FlowPanel({
  projectId,
  flow,
  error,
  onRetry,
  retrying,
}: {
  projectId: string;
  flow: Flow | null;
  error: unknown;
  onRetry: () => void;
  retrying: boolean;
}) {
  const steps = flow ? viewSteps(flow.steps, "all") : undefined;
  const drop = steps ? biggestDropOff(steps) : null;
  return (
    <DashPanel
      id="hub-flow"
      title="Flow"
      icon={icon}
      meta="From found to paying"
      action={
        projectId ? (
          // The classes are PanelLink's.
          <Link
            to="/p/$projectId/flow"
            params={{ projectId }}
            className="o-btn o-btn-quiet o-sm o-dash-link"
          >
            Open the flow
            <CaretRightIcon aria-hidden />
          </Link>
        ) : undefined
      }
      className="o-hub-cq"
      wide
    >
      {error && !flow ? (
        <PanelError
          title="Couldn't load the flow"
          error={error}
          onRetry={onRetry}
          retrying={retrying}
        />
      ) : (
        <>
          <ol className="o-hub-flow" aria-busy={steps ? undefined : true}>
            {steps
              ? steps.map((step, index) => (
                  <StepCell
                    key={step.id}
                    projectId={projectId}
                    step={step}
                    last={index === steps.length - 1}
                    drop={step.id === drop?.id}
                  />
                ))
              : FLOW_STEPS.map((id) => <GhostCell key={id} />)}
          </ol>
          <DropOff steps={steps} drop={drop} days={OVERVIEW_DAYS} />
        </>
      )}
    </DashPanel>
  );
}
