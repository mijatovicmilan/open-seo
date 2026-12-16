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
import { indexOverviewOptions } from "../index/indexQueries";
import { IndexPagesPanel } from "../index/IndexPagesPanel";
import {
  AiSearchPanel,
  IndexSummaryPanel,
  NotIndexedReasonsPanel,
} from "../index/IndexSummary";

// Seenly growth hub, area B (fork feature, see FORK-CHANGES.md): the Index
// screen. Per page: Google's verdict and reason, Bing's state, and AI
// search numbers; the reasons pages are not indexed with their fixes; and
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
        <Panel>
          <PanelHead title="Index" />
          <div className="px-5 pb-5">
            <dl className="o-metrics mt-0!" role="status" aria-label="Loading">
              {[0, 1, 2].map((index) => (
                <div key={index} className="o-metric">
                  <dt>
                    <span className="o-ghost" style={{ width: 96 }} />
                  </dt>
                  <dd>
                    <span
                      className="o-ghost"
                      style={{ width: 64, height: 24 }}
                    />
                  </dd>
                </div>
              ))}
            </dl>
            {inspectionConnected ? (
              <p className="mt-3 text-xs leading-[18px]">
                <span className="o-ghost" style={{ width: 360 }} />
              </p>
            ) : null}
          </div>
        </Panel>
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
              {
                id: "crawl",
                header: "Last crawl",
                width: "96px",
                hideBelow: 900,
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
      <IndexSummaryPanel
        overview={overview}
        bingConnected={bingConnected}
        aiConnected={aiConnected}
        inspectionConnected={inspectionConnected}
      />
      <MissingSources projectId={projectId} connectedIds={ids} />
      {inspectionConnected ? (
        <NotIndexedReasonsPanel overview={overview} />
      ) : null}
      <IndexPagesPanel
        projectId={projectId}
        overview={overview}
        bingConnected={bingConnected}
        aiConnected={aiConnected}
      />
      {aiConnected ? <AiSearchPanel overview={overview} /> : null}
      <BingAiPanel projectId={projectId} />
    </>
  );
}

export function IndexScreen({ projectId }: { projectId: string }) {
  return (
    <HubScreen
      projectId={projectId}
      area="index"
      title="Index"
      description="Whether Google and Bing have indexed each page, and how AI search shows it."
      icon={ListChecksIcon}
    >
      {(connected) => (
        <IndexContent projectId={projectId} connected={connected} />
      )}
    </HubScreen>
  );
}
