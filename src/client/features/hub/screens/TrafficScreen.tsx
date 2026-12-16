import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowClockwiseIcon, UsersThreeIcon } from "@phosphor-icons/react";
import { Btn, Panel, SectionMessage } from "@/client/components/optic";
import type { TrafficRange } from "@/types/schemas/hub-traffic";
import { refreshHubConnector } from "@/serverFunctions/hub";
import { HubScreen } from "../HubScreen";
import { hubSourcesQueryKey, type HubSource } from "../hubQueries";
import { PagesPanel } from "../traffic/PagesPanel";
import { SignupsPanel } from "../traffic/SignupsPanel";
import { TrafficOverviewPanel } from "../traffic/TrafficOverviewPanel";
import { flowOptions } from "../flow/flowQueries";
import { flowPeople, trafficOverviewOptions } from "../traffic/trafficQueries";

// Seenly growth hub: the Traffic screen. Who comes, from which channel (AI
// assistants included) and to which page, and the signups their CTA clicks
// lead to. HubScreen shows the Connect state until PostHog traffic is
// connected; until its first sync has run, this shows that instead of
// empty tables.

function FirstSync({
  projectId,
  source,
}: {
  projectId: string;
  source: HubSource;
}) {
  const queryClient = useQueryClient();
  const sync = useMutation({
    mutationFn: () =>
      refreshHubConnector({ data: { projectId, connector: source.id } }),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: hubSourcesQueryKey(projectId),
        }),
        queryClient.invalidateQueries({ queryKey: ["hubTraffic", projectId] }),
      ]),
  });
  const failed =
    (sync.data && !sync.data.ok ? sync.data.message : null) ??
    (source.lastRun?.status === "error" ? source.lastRun.message : null);
  return (
    <Panel>
      <SectionMessage
        size="page"
        icon={UsersThreeIcon}
        tone={failed ? "bad" : "neutral"}
        title={failed ? "The first sync failed" : "Not synced yet"}
        actions={
          <Btn
            variant="primary"
            pending={sync.isPending}
            icon={<ArrowClockwiseIcon aria-hidden />}
            onClick={() => sync.mutate()}
          >
            {failed ? "Try again" : "Sync now"}
          </Btn>
        }
      >
        {failed ??
          "The first sync reads the last 90 days of visits, CTA clicks and signups from PostHog. It runs within the hour, or now."}
      </SectionMessage>
    </Panel>
  );
}

function TrafficContent({
  projectId,
  source,
  days,
  onDays,
}: {
  projectId: string;
  source: HubSource;
  days: TrafficRange;
  onDays: (days: TrafficRange) => void;
}) {
  const query = useQuery(trafficOverviewOptions(projectId, days));
  const overview = query.data;
  const loading = !overview && !query.isError;
  // Clicks and signups as Flow and the dashboard count them.
  const flow = useQuery(flowOptions(projectId, days));
  const people = flowPeople(flow.data, flow.isError);

  if (!source.lastSuccessAt) {
    return <FirstSync projectId={projectId} source={source} />;
  }
  return (
    <>
      <TrafficOverviewPanel
        projectId={projectId}
        overview={overview}
        people={people}
        days={days}
        onDays={onDays}
        error={query.error}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
      {query.isError && !overview ? null : (
        <>
          <PagesPanel overview={overview} loading={loading} />
          <SignupsPanel
            projectId={projectId}
            overview={overview}
            people={people}
            loading={loading}
          />
        </>
      )}
    </>
  );
}

export function TrafficScreen({
  projectId,
  days,
  onDays,
}: {
  projectId: string;
  days: TrafficRange;
  onDays: (days: TrafficRange) => void;
}) {
  return (
    <HubScreen
      projectId={projectId}
      area="traffic"
      title="Traffic"
      description="Visits per page and channel, AI assistants included, and the signups they lead to."
      icon={UsersThreeIcon}
    >
      {(connected) => {
        const source = connected.find(
          (entry) => entry.id === "posthog_traffic",
        );
        return source ? (
          <TrafficContent
            projectId={projectId}
            source={source}
            days={days}
            onDays={onDays}
          />
        ) : null;
      }}
    </HubScreen>
  );
}
