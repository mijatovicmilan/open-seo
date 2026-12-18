import { useQuery } from "@tanstack/react-query";
import { FunnelSimpleIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { WebJourney } from "../../growth/WebJourney";
import { Activation } from "../../growth/ActivityPanels";
import { useActivity } from "../../growth/activity";
import { Panel, SectionMessage, Seg } from "@/client/components/optic";
import { LoadError } from "@/client/features/settings/optic/layout";
import type {
  FlowRange,
  FlowStepId,
  FlowViewChannel,
} from "@/types/schemas/hub-flow";
import { HubScreen } from "../HubScreen";
import type { ChipSource } from "../ServiceIcon";
import { SourceChips } from "../SourceChips";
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

/** The compared ranges, short ("Nov 19–Dec 16 vs Oct 22–Nov 18"),
 *  and every connected source the steps read, once each. */
function flowHeader(flow: Flow) {
  const sources = new Map<string, ChipSource>();
  for (const step of flow.steps) {
    for (const source of step.sources) {
      if (source.connected) sources.set(source.id, source);
    }
  }
  const { current, previous } = flow.ranges;
  const now = current.visits ?? current.crawls;
  const before = previous.visits ?? previous.crawls;
  const period =
    now && before
      ? `${shortDay(now.start)}–${shortDay(now.end)} vs ${shortDay(before.start)}–${shortDay(before.end)}`
      : `Last ${flow.days} days`;
  return { period, sources: [...sources.values()] };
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
  const { report } = useActivity(projectId);
  const [mode, setMode] = useState<"web" | "app" | "stages">("web");
  const tab =
    view.step ||
    (view.channel !== "all" && mode === "web") ||
    (mode === "app" && !report)
      ? "stages"
      : mode;
  // The same query as the funnel's, so it reads the answer on screen.
  const query = useQuery(flowOptions(projectId, view.days));
  const flow = query.data?.ok ? query.data.value : undefined;
  const header = flow ? flowHeader(flow) : null;
  return (
    <HubScreen
      projectId={projectId}
      area="core"
      title="Funnels"
      description="Measure steps within a visit or compare totals across sources."
      actions={
        <Seg
          label="Funnel type"
          size="sm"
          value={tab}
          onChange={(value) => {
            setMode(value);
            if (view.step || view.channel !== "all")
              onView({ step: null, channel: "all" });
          }}
          options={[
            { value: "web", label: "Website" },
            ...(report ? [{ value: "app" as const, label: "App" }] : []),
            { value: "stages", label: "All stages" },
          ]}
        />
      }
      icon={FunnelSimpleIcon}
      freshness={
        // The ghost holds the line while the flow loads; a flow that could
        // not load leaves the area's chips.
        tab === "stages" && (header || query.isPending) ? (
          <SourceChips
            period={
              header?.period ?? (
                <span className="o-ghost" style={{ width: 210 }} />
              )
            }
            sources={header?.sources}
          />
        ) : undefined
      }
    >
      {() =>
        tab === "web" ? (
          <WebJourney projectId={projectId} />
        ) : tab === "app" && report ? (
          <>
            <p className="o-growth-note">
              {report.periodDays} days through {report.generatedAt.slice(0, 10)}
            </p>
            <Activation data={report} />
          </>
        ) : (
          <FlowContent projectId={projectId} view={view} onView={onView} />
        )
      }
    </HubScreen>
  );
}
