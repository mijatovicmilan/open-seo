import { useQuery } from "@tanstack/react-query";
import { flowOptions } from "../flow/flowQueries";
import { hubSourcesOptions } from "../hubQueries";
import { trafficOverviewOptions } from "../traffic/trafficQueries";
import { DataHealthPanel } from "./DataHealthPanel";
import { FlowPanel } from "./FlowPanel";
import { InboxGhost, InboxSummary } from "./InboxSummary";
import { KpiPanel } from "./KpiPanel";
import { checklist, sourceHealth } from "./overviewHealth";
import { errorsKpi, flowKpis, partialStarts } from "./overviewModel";
import { newErrorsOptions, OVERVIEW_DAYS } from "./overviewQueries";
import { VisitorsPanel } from "./VisitorsPanel";

// Seenly growth hub, dashboard overview (fork feature, see
// FORK-CHANGES.md): the top of the project's dashboard. The headline
// numbers across every source, the flow from found to paying, where
// visitors come from, the inbox's best insights and how complete the data
// is, all for the last 28 days against the 28 before. Each panel keeps its
// size while it loads and says why when a source gives nothing.

export function HubOverview({ projectId }: { projectId: string }) {
  const flowQuery = useQuery(flowOptions(projectId, OVERVIEW_DAYS));
  const sourcesQuery = useQuery(hubSourcesOptions(projectId));
  const errorsQuery = useQuery(newErrorsOptions(projectId));
  const trafficQuery = useQuery(
    trafficOverviewOptions(projectId, OVERVIEW_DAYS),
  );

  // A setup problem comes back as data with its message.
  const result = flowQuery.data;
  const flow = result?.ok ? result.value : null;
  const flowError =
    result && !result.ok ? new Error(result.message) : flowQuery.error;
  const retryFlow = () => void flowQuery.refetch();
  const sources = sourcesQuery.data?.sources ?? null;
  const sentry = sources?.find((source) => source.id === "sentry") ?? null;

  const kpis = flow
    ? [
        ...flowKpis(flow),
        sourcesQuery.isError || errorsQuery.isError
          ? errorsKpi(null, null, true)
          : sources && errorsQuery.data
            ? errorsKpi(errorsQuery.data, sentry)
            : null,
      ]
    : null;

  return (
    <>
      <KpiPanel
        projectId={projectId}
        kpis={kpis}
        partial={flow ? partialStarts(flow, errorsQuery.data ?? null) : null}
        error={flowError}
        onRetry={retryFlow}
        retrying={flowQuery.isFetching}
      />
      <FlowPanel
        projectId={projectId}
        flow={flow}
        error={flowError}
        onRetry={retryFlow}
        retrying={flowQuery.isFetching}
      />
      <VisitorsPanel
        projectId={projectId}
        flow={{
          data: flow,
          error: flowError,
          retry: retryFlow,
          retrying: flowQuery.isFetching,
        }}
        traffic={{
          data: trafficQuery.data,
          error: trafficQuery.error,
          retry: () => void trafficQuery.refetch(),
          retrying: trafficQuery.isFetching,
        }}
      />
      <InboxSummary projectId={projectId} />
      <DataHealthPanel
        projectId={projectId}
        checklist={flow && sources ? checklist(flow, sources) : null}
        sources={sources ? sourceHealth(sources, flow) : null}
        error={sourcesQuery.error}
        onRetry={() => void sourcesQuery.refetch()}
        retrying={sourcesQuery.isFetching}
      />
    </>
  );
}

const idle = { data: null, error: null, retry: () => {}, retrying: false };

/** The same panels before the dashboard's data arrives, so nothing moves
 *  when it lands. */
export function HubOverviewSkeleton() {
  return (
    <>
      <KpiPanel
        projectId=""
        kpis={null}
        partial={null}
        error={null}
        onRetry={idle.retry}
        retrying={false}
      />
      <FlowPanel
        projectId=""
        flow={null}
        error={null}
        onRetry={idle.retry}
        retrying={false}
      />
      <VisitorsPanel
        projectId=""
        flow={idle}
        traffic={{ ...idle, data: undefined }}
      />
      <InboxGhost />
      <DataHealthPanel
        projectId=""
        checklist={null}
        sources={null}
        error={null}
        onRetry={idle.retry}
        retrying={false}
      />
    </>
  );
}
