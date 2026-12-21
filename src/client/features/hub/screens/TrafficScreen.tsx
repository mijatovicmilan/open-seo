import { Link } from "@tanstack/react-router";
import { SourcesTable } from "../../growth/ActivityPanels";
import { useActivity } from "../../growth/activity";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowClockwiseIcon, UsersThreeIcon } from "@phosphor-icons/react";
import { Btn, Panel, SectionMessage, Seg } from "@/client/components/optic";
import { LoadError } from "@/client/features/settings/optic/layout";
import { TRAFFIC_RANGES, type TrafficRange } from "@/types/schemas/hub-traffic";
import { refreshHubConnector } from "@/serverFunctions/hub";
import { hubBreakdownsOptions } from "../breakdownsQueries";
import { HubScreen } from "../HubScreen";
import { hubSourcesQueryKey, type HubSource } from "../hubQueries";
import { SignupsPanel } from "../traffic/SignupsPanel";
import { TrafficBoard } from "../traffic/TrafficBoard";
import {
  CountriesCard,
  DevicesCard,
  PagesCard,
  SourcesCard,
} from "../traffic/TrafficBreakdowns";
import { channelLabel } from "../viz/channels";
import { countryLabel } from "../viz/CountryList";
import { FilterChips, useHubFilters } from "../viz/useHubFilters";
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
        queryClient.invalidateQueries({
          queryKey: ["hubBreakdowns", projectId],
        }),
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

type Field = "channel" | "country";
const FIELDS = ["channel", "country"] as const;

function TrafficContent({
  projectId,
  source,
  days,
  f,
  onFilters,
}: {
  projectId: string;
  source: HubSource;
  days: TrafficRange;
  f: string | undefined;
  onFilters: (next: string | undefined) => void;
}) {
  const filters = useHubFilters(f, onFilters, FIELDS);
  const channel = filters.get("channel");
  const country = filters.get("country");
  const query = useQuery(
    trafficOverviewOptions(projectId, days, country, channel),
  );
  // A placeholder from another filter must not show as this one's.
  const overview =
    query.data &&
    query.data.channel === channel &&
    (query.data.country?.code ?? null) === country
      ? query.data
      : undefined;
  const breakdowns = useQuery(hubBreakdownsOptions(projectId, days, channel));
  const visits =
    breakdowns.data?.channel === channel ? breakdowns.data.visits : undefined;
  // Clicks and signups as Flow and the dashboard count them.
  const flow = useQuery(flowOptions(projectId, days));
  const people = flowPeople(flow.data, flow.isError);
  const active = { channel, country };
  const select = (field: Field, value: string) => filters.toggle(field, value);

  if (!source.lastSuccessAt) {
    return <FirstSync projectId={projectId} source={source} />;
  }
  return (
    <>
      {filters.filters.length > 0 ? (
        <div className="o-hub-traffic-bar">
          <FilterChips
            filters={filters.filters}
            names={{ channel: "Channel", country: "Country" }}
            format={(field, value) =>
              field === "country" ? countryLabel(value) : channelLabel(value)
            }
            onRemove={filters.remove}
            onClear={filters.clear}
          />
        </div>
      ) : null}
      {query.isError && !query.data ? (
        <Panel>
          <LoadError
            error={query.error}
            fallback="Traffic could not be loaded."
            onRetry={() => void query.refetch()}
            retrying={query.isFetching}
          />
        </Panel>
      ) : (
        <>
          <TrafficBoard
            projectId={projectId}
            sources={[source]}
            overview={overview}
            people={people}
            days={days}
            filters={active}
            onChannel={(next) =>
              next ? filters.set("channel", next) : filters.remove("channel")
            }
          />
          <div className="o-viz-grid">
            <SourcesCard
              overview={overview}
              filters={active}
              onSelect={select}
            />
            <PagesCard overview={overview} filters={active} />
          </div>
          <CountriesCard visits={visits} filters={active} onSelect={select} />
          <DevicesCard visits={visits} filters={active} />
          <SignupsPanel
            projectId={projectId}
            overview={overview}
            people={people}
            filters={active}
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
  f,
  onFilters,
}: {
  projectId: string;
  days: TrafficRange;
  onDays: (days: TrafficRange) => void;
  /** The URL's filters ("channel:Direct,country:RS"). */
  f: string | undefined;
  onFilters: (next: string | undefined) => void;
}) {
  const { report } = useActivity(projectId);
  return (
    <HubScreen
      projectId={projectId}
      area="traffic"
      title="Acquisition"
      description="Visits per page and channel, AI assistants included, and the signups they lead to."
      icon={UsersThreeIcon}
      actions={
        <div className="o-growth-actions">
          <Link
            className="o-btn o-btn-secondary o-sm"
            to="/p/$projectId/stores"
            params={{ projectId }}
          >
            App stores
          </Link>
          <Seg
            label="Period"
            size="sm"
            value={days}
            onChange={onDays}
            options={TRAFFIC_RANGES.map((value) => ({
              value,
              label: `${value} days`,
            }))}
          />
        </div>
      }
    >
      {(connected) => {
        const source = connected.find(
          (entry) => entry.id === "posthog_traffic",
        );
        return source ? (
          <>
            {report && !f ? <SourcesTable data={report} /> : null}
            <TrafficContent
              projectId={projectId}
              source={source}
              days={days}
              f={f}
              onFilters={onFilters}
            />
          </>
        ) : null;
      }}
    </HubScreen>
  );
}
