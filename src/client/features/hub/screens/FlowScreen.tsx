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
import { FlowPagesPanel } from "../flow/FlowPagesPanel";
import { flowOptions, type Flow } from "../flow/flowQueries";
import { FlowStages } from "../flow/FlowStages";
import { biggestDropOff, viewSteps } from "../flow/flowView";
import { StageDrawer } from "../flow/StageDrawer";
import { shortDay } from "../discovery/discoveryQueries";

// Seenly growth hub: the Flow screen, the site's path from being found to
// paying. The stages as bars (each stage's number, change, the share that
// moved on and what dropped), with the biggest drop in a sentence above;
// the top pages with their own flow, each opening its Discovery drawer; a
// stage opens its own drawer. Range, channel and open stage live in the
// URL.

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
  return (
    <div className="space-y-4">
      <FlowStages
        projectId={projectId}
        steps={steps}
        drop={drop}
        days={view.days}
        channel={view.channel}
        onView={onView}
      />
      <FlowPagesPanel projectId={projectId} flow={flow} days={view.days} />
      <StageDrawer
        projectId={projectId}
        flow={flow}
        steps={steps}
        open={view.step}
        days={view.days}
        onClose={() => onView({ step: null })}
      />
    </div>
  );
}

/** "Nov 19 – Dec 16 vs Oct 22 – Nov 18 · 11 sources, Search Console
 *  synced yesterday": the range and the stalest source, every source in
 *  the title. */
function flowFreshness(
  flow: Flow | undefined,
): { text: string; title: string } | null {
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
  const { current, previous } = flow.ranges;
  const now = current.visits ?? current.crawls;
  const before = previous.visits ?? previous.crawls;
  const range =
    now && before
      ? `${shortDay(now.start)} – ${shortDay(now.end)} vs ${shortDay(before.start)} – ${shortDay(before.end)}`
      : `Last ${flow.days} days`;
  if (list.length === 0) return { text: range, title: range };
  const stalest = list.reduce((a, b) =>
    (a.lastSuccessAt ?? "") <= (b.lastSuccessAt ?? "") ? a : b,
  );
  return {
    text: `${range} · ${list.length} sources, oldest sync ${stalest.label} ${formatRelativeTime(stalest.lastSuccessAt ?? "")}`,
    title: `From ${listNames(list.map((source) => source.label))}. Each source counts its own days.`,
  };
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
          <span
            className="block min-h-4 text-xs leading-4 text-(--o-ink-2) max-md:min-h-8"
            title={freshness?.title}
          >
            {freshness?.text ?? (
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
