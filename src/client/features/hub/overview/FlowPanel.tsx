import { CaretRightIcon, FunnelSimpleIcon } from "@phosphor-icons/react";
import { fmtCompact } from "@/client/components/optic";
import { Link } from "@tanstack/react-router";
import {
  DashPanel,
  Ghost,
  PanelError,
} from "@/client/features/dashboard/parts";
import { FLOW_STEPS } from "@/types/schemas/hub-flow";
import { changeOf, isPartial, type FlowData } from "./overviewModel";
import { Delta, percentText } from "./overviewParts";
import { flowHref } from "./overviewQueries";

// Seenly growth hub, dashboard overview (fork feature, see
// FORK-CHANGES.md): the eight steps from found to paying, compact: each
// step's number and change, and the share that moves on to the next. An
// empty step shows why instead of a zero. The Flow screen has the rest.

const icon = <FunnelSimpleIcon className="o-dash-src-ic" aria-hidden />;

type Step = FlowData["steps"][number];

function StepCell({ step, last }: { step: Step; last: boolean }) {
  const next = step.toNext;
  return (
    <li className="o-hub-step">
      <span className="o-hub-step-label" title={step.label}>
        {step.label}
        {step.testData ? " (test data)" : ""}
      </span>
      <span className="o-hub-step-v">
        {step.value === null ? (
          <span className="o-v o-nil">–</span>
        ) : (
          <>
            <span className="o-v" title={`${step.value} ${step.unit}`}>
              {fmtCompact(step.value)}
            </span>
            <Delta
              change={changeOf(step.value, step.previous, {
                partial: isPartial(step),
              })}
            />
          </>
        )}
      </span>
      <span
        className="o-hub-line"
        title={step.empty ? step.empty.reason : step.unit}
      >
        {step.empty ? step.empty.reason : step.unit}
      </span>
      {/* The last step has no next one; its row still holds the height. */}
      <span
        className="o-hub-step-next"
        title={
          next?.share != null
            ? `${percentText(next.share)} ${next.label}`
            : undefined
        }
      >
        {!last && next?.share != null ? (
          <>
            <CaretRightIcon aria-hidden />
            {percentText(next.share)}
            <span className="o-hub-of">{next.label}</span>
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
      <span className="o-hub-line o-hub-ghost-line">
        <Ghost width="80%" height={6} />
      </span>
      <span className="o-hub-step-next o-hub-ghost-line">
        <Ghost width={36} height={6} />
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
  flow: FlowData | null;
  error: unknown;
  onRetry: () => void;
  retrying: boolean;
}) {
  return (
    <DashPanel
      id="hub-flow"
      title="Flow"
      icon={icon}
      meta="From found to paying"
      action={
        projectId ? (
          // The Flow screen's route lands with its own change; a plain
          // path until then. The classes are PanelLink's.
          <Link
            to={flowHref(projectId)}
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
        <ol className="o-hub-flow" aria-busy={flow ? undefined : true}>
          {flow
            ? flow.steps.map((step, index) => (
                <StepCell
                  key={step.id}
                  step={step}
                  last={index === flow.steps.length - 1}
                />
              ))
            : FLOW_STEPS.map((id) => <GhostCell key={id} />)}
        </ol>
      )}
    </DashPanel>
  );
}
