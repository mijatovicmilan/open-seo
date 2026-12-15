import { useQuery } from "@tanstack/react-query";
import { FunnelSimpleIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { Panel, SectionMessage } from "@/client/components/optic";
import { LoadError } from "@/client/features/settings/optic/layout";
import type {
  FlowRange,
  FlowStepId,
  FlowViewChannel,
} from "@/types/schemas/hub-flow";
import { HubScreen } from "../HubScreen";
import { FlowFunnel } from "../flow/FlowFunnel";
import { FlowPagesPanel } from "../flow/FlowPagesPanel";
import { flowOptions } from "../flow/flowQueries";
import { biggestDropOff, viewSteps } from "../flow/flowView";
import { STEP_DETAILS_ID, StepDetails } from "../flow/StepDetails";

// Seenly growth hub: the Flow screen, the site's path from being found to
// paying. The funnel first (each step's number, change, the share that
// moves on and its sources), with the biggest drop-off in a sentence; the
// top pages with their own flow, each opening its Discovery drawer; then
// the open step's details, last because their height depends on the step.
// Range, channel and open step live in the URL.

type FlowView = {
  days: FlowRange;
  channel: FlowViewChannel;
  step: FlowStepId | null;
};

function FlowContent({
  projectId,
  view,
  onView,
}: {
  projectId: string;
  view: FlowView;
  onView: (next: Partial<FlowView>) => void;
}) {
  const query = useQuery(flowOptions(projectId, view.days));
  const result = query.data;
  if (query.isError && !result) {
    return (
      <Panel>
        <LoadError
          error={query.error}
          fallback="The flow could not be loaded."
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      </Panel>
    );
  }
  if (result && !result.ok) {
    return (
      <Panel>
        <SectionMessage
          size="page"
          tone="warn"
          icon={WarningCircleIcon}
          title="The flow could not be read"
        >
          {result.message}
        </SectionMessage>
      </Panel>
    );
  }
  const flow = result?.value;
  const steps = flow ? viewSteps(flow.steps, view.channel) : undefined;
  const drop = steps ? biggestDropOff(steps) : null;
  const selected = view.step ?? drop?.id ?? "found";
  const index = steps ? steps.findIndex((step) => step.id === selected) : 0;
  return (
    <div className="space-y-4">
      <FlowFunnel
        projectId={projectId}
        flow={flow}
        steps={steps}
        drop={drop}
        selected={selected}
        days={view.days}
        channel={view.channel}
        onView={(next) => {
          onView(next);
          // The details sit under the pages, so bring them into view.
          if (next.step) {
            requestAnimationFrame(() =>
              document
                .getElementById(STEP_DETAILS_ID)
                ?.scrollIntoView({ behavior: "smooth", block: "start" }),
            );
          }
        }}
      />
      <FlowPagesPanel projectId={projectId} flow={flow} days={view.days} />
      <StepDetails
        projectId={projectId}
        flow={flow}
        step={steps?.[index]}
        index={index}
      />
    </div>
  );
}

export function FlowScreen({
  projectId,
  view,
  onView,
}: {
  projectId: string;
  view: FlowView;
  onView: (next: Partial<FlowView>) => void;
}) {
  return (
    <HubScreen
      projectId={projectId}
      area="core"
      title="Flow"
      description="The path from being found to paying, step by step."
      icon={FunnelSimpleIcon}
    >
      {() => <FlowContent projectId={projectId} view={view} onView={onView} />}
    </HubScreen>
  );
}
