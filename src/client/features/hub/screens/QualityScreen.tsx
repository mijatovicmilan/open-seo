import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BugIcon, GaugeIcon } from "@phosphor-icons/react";
import { Panel, PanelHead } from "@/client/components/optic";
import { HUB_SENTRY_SCOPES } from "@/shared/hubEnums";
import { GhostRows, LoadError } from "@/client/features/settings/optic/layout";
import { HubScreen } from "../HubScreen";
import { hubSourcesOptions, type HubSource } from "../hubQueries";
import { CwvSection } from "../quality/CwvPanel";
import { ErrorsSection } from "../quality/ErrorsPanel";
import {
  qualityOverviewOptions,
  type QualityScope,
} from "../quality/qualityQueries";
import { ConnectPanel } from "../quality/SourceStates";
import { TimelinePanel } from "../quality/TimelinePanel";

// Seenly growth hub, area F (Quality): Core Web Vitals from the Chrome UX
// Report, Sentry errors and releases, and the timeline of everything the
// hub marks on its charts, each section titled above its panels. A source not connected yet shows how to connect
// it in its own place; the frame shows the Connect state while neither is.

/** A section's title and its panel's ghost while the data loads. */
function GhostSection({ title }: { title: string }) {
  return (
    <>
      <div className="o-biz-bar">
        <h2 className="o-biz-bar-title">{title}</h2>
      </div>
      <Panel>
        <GhostRows rows={2} />
      </Panel>
    </>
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
  // the switch. Until it is used, the first scope with issues.
  const [scope, setScope] = useState<QualityScope | null>(null);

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
  const busiest =
    scopes.find((each) => data?.issues.some((issue) => issue.scope === each)) ??
    "web";
  const shownScope = scope && scopes.includes(scope) ? scope : busiest;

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
        <CwvSection projectId={projectId} source={crux} data={data} />
      ) : (
        <GhostSection title="Core Web Vitals" />
      )}
      {!sentry ? (
        <ConnectPanel
          projectId={projectId}
          source={all.find((source) => source.id === "sentry")}
          icon={BugIcon}
          title="Trace drops to errors and releases"
        />
      ) : data ? (
        <ErrorsSection
          projectId={projectId}
          source={sentry}
          data={data}
          scope={shownScope}
          scopes={scopes}
          onScope={setScope}
        />
      ) : (
        <GhostSection title="Errors" />
      )}
      {data ? (
        <TimelinePanel
          annotations={data.annotations.filter(
            (note) => note.scope === shownScope,
          )}
          scope={switchable ? shownScope : undefined}
        />
      ) : (
        <Panel>
          <PanelHead title="Timeline" />
          <GhostRows rows={4} />
        </Panel>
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
