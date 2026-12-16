import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BugIcon, GaugeIcon } from "@phosphor-icons/react";
import { Panel, PanelHead } from "@/client/components/optic";
import { HUB_SENTRY_SCOPES } from "@/shared/hubEnums";
import { GhostRows, LoadError } from "@/client/features/settings/optic/layout";
import { HubScreen } from "../HubScreen";
import { hubSourcesOptions, type HubSource } from "../hubQueries";
import { CwvPanel } from "../quality/CwvPanel";
import { ErrorsPanel } from "../quality/ErrorsPanel";
import {
  qualityOverviewOptions,
  type QualityScope,
} from "../quality/qualityQueries";
import { ConnectPanel } from "../quality/SourceStates";
import { TimelinePanel } from "../quality/TimelinePanel";

// Seenly growth hub, area F (Quality): Core Web Vitals from the Chrome UX
// Report, Sentry errors and releases, and the timeline of everything the
// hub marks on its charts. A source not connected yet shows how to connect
// it in its own place; the frame shows the Connect state while neither is.

function GhostPanel({ title }: { title: string }) {
  return (
    <Panel>
      <PanelHead title={title} />
      <GhostRows rows={4} />
    </Panel>
  );
}

function QualityContent({
  projectId,
  connected,
}: {
  projectId: string;
  connected: HubSource[];
}) {
  const sources = useQuery(hubSourcesOptions(projectId));
  const overview = useQuery(qualityOverviewOptions(projectId));
  const crux = connected.find((source) => source.id === "crux");
  const sentry = connected.find((source) => source.id === "sentry");
  const all = sources.data?.sources ?? [];
  // Site, backend API or mobile app: the errors and the timeline follow
  // the switch.
  const [scope, setScope] = useState<QualityScope>("web");

  if (overview.isError && !overview.data) {
    return (
      <Panel>
        <LoadError
          error={overview.error}
          fallback="Quality data could not be loaded."
          onRetry={() => void overview.refetch()}
          retrying={overview.isFetching}
        />
      </Panel>
    );
  }
  const data = overview.data;
  // The site always; the API and the app once their Sentry projects have
  // anything.
  const scopes = HUB_SENTRY_SCOPES.filter(
    (each) =>
      each === "web" ||
      data?.issues.some((issue) => issue.scope === each) ||
      data?.annotations.some((note) => note.scope === each),
  );
  const switchable = scopes.length > 1;
  const shownScope = scopes.includes(scope) ? scope : "web";

  return (
    <>
      {!crux ? (
        <ConnectPanel
          projectId={projectId}
          source={all.find((source) => source.id === "crux")}
          icon={GaugeIcon}
          title="See real visitors' Core Web Vitals"
        />
      ) : data ? (
        <CwvPanel projectId={projectId} source={crux} data={data} />
      ) : (
        <GhostPanel title="Core Web Vitals" />
      )}
      {!sentry ? (
        <ConnectPanel
          projectId={projectId}
          source={all.find((source) => source.id === "sentry")}
          icon={BugIcon}
          title="Trace drops to errors and releases"
        />
      ) : data ? (
        <ErrorsPanel
          projectId={projectId}
          source={sentry}
          data={data}
          scope={shownScope}
          scopes={scopes}
          onScope={setScope}
        />
      ) : (
        <GhostPanel title="Errors" />
      )}
      {data ? (
        <TimelinePanel
          annotations={data.annotations.filter(
            (note) => note.scope === shownScope,
          )}
          scope={switchable ? shownScope : undefined}
        />
      ) : (
        <GhostPanel title="Timeline" />
      )}
    </>
  );
}

export function QualityScreen({ projectId }: { projectId: string }) {
  return (
    <HubScreen
      projectId={projectId}
      area="quality"
      title="Quality"
      description="Core Web Vitals from real visitors, errors and releases."
      icon={GaugeIcon}
    >
      {(connected) => (
        <QualityContent projectId={projectId} connected={connected} />
      )}
    </HubScreen>
  );
}
