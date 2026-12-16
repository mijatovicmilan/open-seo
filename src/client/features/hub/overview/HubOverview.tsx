import { useQuery } from "@tanstack/react-query";
import { Panel } from "@/client/components/optic";
import { InfoTip } from "@/client/features/dashboard/parts";
import { LoadError } from "@/client/features/settings/optic/layout";
import { hubBreakdownsOptions } from "../breakdownsQueries";
import { flowOptions, type Flow } from "../flow/flowQueries";
import { CHANGE_RULE } from "../flow/flowView";
import { hubSourcesOptions, needHref } from "../hubQueries";
import { trafficOverviewOptions } from "../traffic/trafficQueries";
import { KpiBoard, type KpiTile } from "../viz/KpiBoard";
import { DataHealthPanel } from "./DataHealthPanel";
import { FlowStrip } from "./FlowStrip";
import { InboxGhost, InboxSummary } from "./InboxSummary";
import { OverviewBreakdowns } from "./OverviewBreakdowns";
import { checklist, sourceHealth, sourceRowCount } from "./overviewHealth";
import { OVERVIEW_DAYS, overviewTiles, partialStarts } from "./overviewModel";
import { newErrorsOptions, overviewSeriesOptions } from "./overviewQueries";

// Seenly growth hub, dashboard overview (fork feature, see
// FORK-CHANGES.md): the top of the project's dashboard, answering "what
// changed". One board of headline tiles whose selected tile draws its
// trend against the range before; where visits come from, what they read,
// from where and on what; the flow in one strip; the inbox's best
// insights; and every source's health. All for the last 28 days against
// the 28 before. Each part keeps its size while it loads.

const COMPARE = `vs prior ${OVERVIEW_DAYS}d`;
const TILE_IDS = ["visits", "search", "ai", "signups", "indexed", "paying"];

const loadingTiles: KpiTile[] = TILE_IDS.map((id) => ({
  id,
  label: "",
  value: null,
  state: "loading",
  // The loaded tiles have sparklines: hold their place.
  spark: [],
}));

/** One fixed line under the chart, so nothing moves when the numbers
 *  land; the rule and the partly covered sources sit behind the (i). */
function Footnote({ flow }: { flow: Flow | null }) {
  const partial = flow ? partialStarts(flow) : [];
  return (
    <p className="o-ovw-foot">
      <span>
        Changes vs the {OVERVIEW_DAYS} days before; grey where that range is
        only partly covered.
      </span>
      <InfoTip label="How changes are counted">
        A change is {CHANGE_RULE}. Each source counts its own days: PostHog in
        its time zone, Cloudflare and billing in UTC, Search Console and Bing up
        to Google's newest final day, as the Search panel below.
        {partial.length > 0 ? ` Partly covered: ${partial.join(" · ")}.` : ""}
      </InfoTip>
    </p>
  );
}

export function HubOverview({ projectId }: { projectId: string }) {
  const flowQuery = useQuery(flowOptions(projectId, OVERVIEW_DAYS));
  const seriesQuery = useQuery(overviewSeriesOptions(projectId));
  const sourcesQuery = useQuery(hubSourcesOptions(projectId));
  const errorsQuery = useQuery(newErrorsOptions(projectId));
  const errors = errorsQuery.data;
  const trafficQuery = useQuery(
    trafficOverviewOptions(projectId, OVERVIEW_DAYS),
  );
  const breakdownsQuery = useQuery(
    hubBreakdownsOptions(projectId, OVERVIEW_DAYS),
  );

  // A setup problem comes back as data with its message.
  const result = flowQuery.data;
  const flow = result?.ok ? result.value : null;
  const flowError =
    result && !result.ok ? new Error(result.message) : flowQuery.error;
  const sources = sourcesQuery.data?.sources ?? null;
  // The tiles wait for the daily series too, so their sparklines never
  // pop in; without the series (it failed) they show without them.
  const series = seriesQuery.data ?? null;
  const tiles =
    flow && (series || seriesQuery.isError)
      ? overviewTiles(flow, series, (href) => needHref(projectId, href))
      : loadingTiles;

  return (
    <>
      {flowError && !flow ? (
        <Panel>
          <LoadError
            error={flowError}
            fallback="The headline numbers could not be loaded."
            onRetry={() => void flowQuery.refetch()}
            retrying={flowQuery.isFetching}
          />
        </Panel>
      ) : (
        <div className="o-ovw-board">
          <KpiBoard
            label={`Last ${OVERVIEW_DAYS} days`}
            compareText={COMPARE}
            tiles={tiles}
            chartHeight={240}
          >
            <Footnote flow={flow} />
          </KpiBoard>
        </div>
      )}
      <OverviewBreakdowns
        projectId={projectId}
        traffic={trafficQuery.data}
        breakdowns={breakdownsQuery.data}
      />
      <FlowStrip projectId={projectId} flow={flow} />
      <InboxSummary projectId={projectId} />
      <DataHealthPanel
        projectId={projectId}
        checklist={flow && sources ? checklist(flow, sources) : null}
        // The list waits for the flow (it adds Search Console and Bing and
        // the checklist), so it lands once, at its full height.
        sources={
          sources && (flow || flowError) ? sourceHealth(sources, flow) : null
        }
        ghostRows={sources ? sourceRowCount(sources) : undefined}
        newErrors={
          errors
            ? errors.web.current + errors.api.current + errors.app.current
            : null
        }
        error={sourcesQuery.error}
        onRetry={() => void sourcesQuery.refetch()}
        retrying={sourcesQuery.isFetching}
      />
    </>
  );
}

/** The same parts before the dashboard's data arrives, so nothing moves
 *  when it lands. */
export function HubOverviewSkeleton() {
  return (
    <>
      <div className="o-ovw-board">
        <KpiBoard
          label={`Last ${OVERVIEW_DAYS} days`}
          compareText={COMPARE}
          tiles={loadingTiles}
          chartHeight={240}
        >
          <Footnote flow={null} />
        </KpiBoard>
      </div>
      <OverviewBreakdowns
        projectId=""
        traffic={undefined}
        breakdowns={undefined}
      />
      <FlowStrip projectId="" flow={null} />
      <InboxGhost />
      <DataHealthPanel
        projectId=""
        checklist={null}
        sources={null}
        newErrors={null}
        error={null}
        onRetry={() => {}}
        retrying={false}
      />
    </>
  );
}
