import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ListChecksIcon, PlugsIcon } from "@phosphor-icons/react";
import {
  btnClass,
  DataGrid,
  Panel,
  PanelHead,
  SectionMessage,
} from "@/client/components/optic";
import { LoadError } from "@/client/features/settings/optic/layout";
import { connectorsInArea } from "@/shared/hubConnectors";
import { HubScreen } from "../HubScreen";
import { hubSourcesOptions, needHref, type HubSource } from "../hubQueries";
import { BingAiPanel } from "../index/BingAiPanel";
import { IndexBoard } from "../index/IndexBoard";
import { bingAiOptions, indexOverviewOptions } from "../index/indexQueries";
import { IndexPagesPanel } from "../index/IndexPagesPanel";
import { GoogleAiCard, ReasonsPanel } from "../index/IndexReasons";
import { useSourceChips } from "../index/SourceChips";
import { KpiBoard } from "../viz/KpiBoard";

// Seenly growth hub, area B (fork feature, see FORK-CHANGES.md): the Index
// screen, after Search Console's Page indexing report. The KPI board (Google
// index, Bing proof, AI impressions and citations), why pages are not
// indexed with who can fix it, Google's AI search, every page's state, and
// Bing's AI Performance uploads. Sources that are not connected say so in
// place of their numbers.

/** The area's sources that still need something, with where to fix it. */
function MissingSources({
  projectId,
  connectedIds,
}: {
  projectId: string;
  connectedIds: Set<string>;
}) {
  const sources = useQuery(hubSourcesOptions(projectId)).data?.sources ?? [];
  const ids: readonly string[] = connectorsInArea("index");
  const missing = sources.filter(
    (source: HubSource) =>
      ids.includes(source.id) &&
      source.available &&
      source.id !== "bing_ai" &&
      !connectedIds.has(source.id),
  );
  if (missing.length === 0) return null;
  const first = missing.find((source) => source.needs.length > 0) ?? missing[0];
  const need = first.needs[0];
  return (
    <Panel>
      <SectionMessage
        compact
        icon={PlugsIcon}
        title={`Not connected: ${missing.map((source) => source.label).join(", ")}`}
        actions={
          <Link
            to={
              need?.href
                ? needHref(projectId, need.href)
                : `/p/${projectId}/settings/integrations#sources`
            }
            className={btnClass("secondary", "sm")}
          >
            {need ? "Fix it" : "Connect"}
          </Link>
        }
      >
        {need ? `${first.label}: ${need.message}` : first.description}
      </SectionMessage>
    </Panel>
  );
}

function IndexContent({
  projectId,
  connected,
}: {
  projectId: string;
  connected: HubSource[];
}) {
  const ids = new Set<string>(connected.map((source) => source.id));
  const query = useQuery(indexOverviewOptions(projectId));
  const bingAi = useQuery(bingAiOptions(projectId));
  const inspectionConnected = ids.has("url_inspection");
  const aiConnected = ids.has("gsc_ai");
  const bingConnected = ids.has("bing_index");

  if (query.isError && !query.data) {
    return (
      <Panel>
        <LoadError
          error={query.error}
          fallback="The index state could not be loaded."
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      </Panel>
    );
  }
  if (!query.data) {
    return (
      <>
        <div className="o-hubc-board">
          <KpiBoard
            label="Index numbers"
            compareText="vs previous 28 days"
            tiles={["indexed", "not-indexed", "bing", "ai", "bing-ai"].map(
              (id) => ({ id, label: id, value: null, state: "loading" }),
            )}
          />
        </div>
        <Panel>
          <PanelHead title="Pages" />
          <DataGrid
            label="Loading pages"
            columns={[
              {
                id: "path",
                header: "Page",
                width: "minmax(180px, 1fr)",
                cell: () => null,
              },
              {
                id: "google",
                header: "Google",
                width: "minmax(150px, 240px)",
                cell: () => null,
              },
            ]}
            rows={[]}
            getRowId={() => ""}
            loading={6}
          />
        </Panel>
      </>
    );
  }

  const overview = query.data;
  return (
    <>
      <MissingSources projectId={projectId} connectedIds={ids} />
      <IndexBoard
        overview={overview}
        bingAi={bingAi.data}
        projectId={projectId}
        inspectionConnected={inspectionConnected}
        bingConnected={bingConnected}
        aiConnected={aiConnected}
      />
      {inspectionConnected || aiConnected ? (
        <div className="o-viz-grid">
          {inspectionConnected ? (
            <ReasonsPanel overview={overview} projectId={projectId} />
          ) : null}
          {aiConnected ? <GoogleAiCard overview={overview} /> : null}
        </div>
      ) : null}
      <IndexPagesPanel
        projectId={projectId}
        overview={overview}
        bingConnected={bingConnected}
        aiConnected={aiConnected}
      />
      <BingAiPanel projectId={projectId} />
    </>
  );
}

export function IndexScreen({ projectId }: { projectId: string }) {
  const chips = useSourceChips(projectId, "index");
  return (
    <HubScreen
      projectId={projectId}
      area="index"
      title="Index"
      description="Whether Google and Bing have indexed each page, and how AI search shows it."
      icon={ListChecksIcon}
      freshness={chips}
    >
      {(connected) => (
        <IndexContent projectId={projectId} connected={connected} />
      )}
    </HubScreen>
  );
}
