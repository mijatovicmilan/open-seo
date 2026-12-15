import { useQuery } from "@tanstack/react-query";
import { FunnelSimpleIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { Panel, SectionMessage } from "@/client/components/optic";
import { LoadError } from "@/client/features/settings/optic/layout";
import { formatRelativeTime } from "@/client/lib/relative-time";
import { listNames } from "@/shared/hubFormat";
import type {
  FlowRange,
  FlowStepId,
  FlowViewChannel,
} from "@/types/schemas/hub-flow";
import { HubScreen } from "../HubScreen";
import { FlowFunnel } from "../flow/FlowFunnel";
import { FlowPagesPanel } from "../flow/FlowPagesPanel";
import { flowOptions, type Flow } from "../flow/flowQueries";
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

/** The sources the flow reads, and when the stalest of them synced. */
function flowFreshness(flow: Flow | undefined): string | null {
  if (!flow) return null;
  const sources = new Map<string, Flow["steps"][number]["sources"][number]>();
  for (const step of flow.steps) {
    for (const source of step.sources) {
      if (source.connected && source.lastSuccessAt) {
        sources.set(source.id, source);
      }
    }
  }
  const list = [...sources.values()];
  if (list.length === 0) return null;
  const stalest = list.reduce((a, b) =>
    (a.lastSuccessAt ?? "") <= (b.lastSuccessAt ?? "") ? a : b,
  );
  const named = listNames(list.map((source) => source.label));
  return `From ${named}. Stalest: ${stalest.label}, synced ${formatRelativeTime(stalest.lastSuccessAt ?? "")}.`;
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
  // The same query as the funnel's, so it reads the answer on screen.
  const query = useQuery(flowOptions(projectId, view.days));
  const flow = query.data?.ok ? query.data.value : undefined;
  const freshness = flowFreshness(flow);
  return (
    <HubScreen
      projectId={projectId}
      area="core"
      title="Flow"
      description="The path from being found to paying, step by step."
      icon={FunnelSimpleIcon}
      freshness={
        // A ghost holds the lines while the flow loads.
        freshness || query.isPending ? (
          <span className="block min-h-8 text-xs leading-4 text-(--o-ink-2) max-md:min-h-16">
            {freshness ?? (
              <span className="o-ghost" style={{ width: "min(420px, 80%)" }} />
            )}
          </span>
        ) : undefined
      }
    >
      {() => <FlowContent projectId={projectId} view={view} onView={onView} />}
    </HubScreen>
  );
}
