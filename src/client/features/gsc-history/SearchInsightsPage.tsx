import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  ArrowClockwiseIcon,
  ClockCounterClockwiseIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import {
  Btn,
  PageFrame,
  PageHead,
  Panel,
  SectionMessage,
  Spinner,
} from "@/client/components/optic";
import { GoogleConnectionCard } from "@/client/features/integrations/GoogleConnectionCard";
import { InsightsControls } from "@/client/features/gsc-history/InsightsControls";
import {
  InsightsDetailSheet,
  type InsightsTarget,
} from "@/client/features/gsc-history/InsightsDetailSheet";
import {
  type Granularity,
  type MetricKey,
  resolveGranularity,
} from "@/client/features/gsc-history/searchSeries";
import { InsightsBody } from "@/client/features/gsc-history/InsightsBody";
import { InsightsOpenContext } from "@/client/features/gsc-history/SearchInsightsSections";
import {
  SyncControl,
  SyncNotices,
} from "@/client/features/gsc-history/SyncStatusLine";
import { useSearchHistorySync } from "@/client/features/gsc-history/useSearchHistorySync";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { getSearchInsights } from "@/serverFunctions/gscHistory";
// Fork addition (FORK-CHANGES.md): PostHog visits and signups.
import { useSearchSignups } from "@/client/features/posthog/SearchSignups";
// Fork addition (FORK-CHANGES.md): Bing Webmaster Tools beside Google.
import {
  hasFilterBingLacks,
  type SearchEngine,
  useBingSearch,
} from "@/client/features/bing/bingSearch";
import { EngineSwitch } from "@/client/features/bing/BingSearchParts";
import type {
  SearchInsightsCompare,
  SearchInsightsRange,
} from "@/types/schemas/gsc-history";

export type SearchInsightsState = {
  engine: SearchEngine;
  range: SearchInsightsRange;
  start?: string;
  end?: string;
  compare: SearchInsightsCompare;
  fresh: boolean;
  gran: Granularity;
  metrics: MetricKey[];
  page?: string;
  query?: string;
  section?: string;
  country?: string;
  device?: "desktop" | "mobile" | "tablet";
};

export type SearchInsightsPatch = Partial<{
  [K in keyof SearchInsightsState]: SearchInsightsState[K] | undefined;
}>;

export function SearchInsightsPage({
  projectId,
  state,
  onChange,
}: {
  projectId: string;
  state: SearchInsightsState;
  onChange: (patch: SearchInsightsPatch) => void;
}) {
  const request = {
    projectId,
    range: state.range,
    start: state.range === "custom" ? state.start : undefined,
    end: state.range === "custom" ? state.end : undefined,
    compare: state.compare,
    fresh: state.fresh || undefined,
    page: state.page || undefined,
    query: state.query || undefined,
    section: state.section || undefined,
    country: state.country || undefined,
    device: state.device,
  };
  const [detail, setDetail] = useState<InsightsTarget | null>(null);
  const insightsQuery = useQuery({
    queryKey: ["searchInsights", projectId, request],
    queryFn: () => getSearchInsights({ data: request }),
    placeholderData: keepPreviousData,
    // Stored data changes only when a sync writes; the sync invalidates.
    staleTime: 60_000,
    // A run started elsewhere (cron, MCP, another tab): poll until it ends.
    refetchInterval: (query) =>
      query.state.data?.status.running ? 15_000 : false,
  });
  const status = insightsQuery.data?.status;
  const insights = insightsQuery.data?.data ?? null;
  const sync = useSearchHistorySync(projectId, status);
  const signups = useSearchSignups(projectId, insights, state);
  const bing = useBingSearch(projectId, insights);
  // Without a Bing connection the page is Google's, whatever the URL says.
  const engine = bing ? state.engine : "google";
  const resolvedGranularity = resolveGranularity(
    state.gran,
    insights?.series.length ?? 28,
  );

  const fetching = insightsQuery.isFetching && !insightsQuery.isPending;

  return (
    // Upstream's GSC Insights styles (search-performance area): the scope
    // bar, metric tiles and detail drawer.
    <div className="o-area-search-performance sp-root">
      <PageFrame
        head={
          <PageHead
            title="Search Insights"
            description={
              engine === "bing"
                ? "Clicks, impressions and top queries in Bing, from your stored Bing Webmaster Tools data."
                : "What changed in Google Search and what to do about it, from your stored Search Console history."
            }
            actions={
              <>
                {bing ? (
                  <EngineSwitch
                    value={engine}
                    onChange={(next) => onChange({ engine: next })}
                  />
                ) : null}
                {status?.connected ? (
                  <SyncControl status={status} sync={sync} />
                ) : null}
              </>
            }
          />
        }
        band={
          status && insights ? (
            <InsightsControls
              key={`${state.range}-${state.start}-${state.end}`}
              range={state.range}
              start={state.start}
              end={state.end}
              compare={state.compare}
              fresh={state.fresh}
              granularity={state.gran}
              resolvedGranularity={resolvedGranularity}
              bounds={{
                oldest: status.oldestDay,
                newest: status.newestDay,
              }}
              page={state.page}
              query={state.query}
              country={state.country}
              device={state.device}
              countries={insights.countries}
              section={state.section}
              sections={insights.sections}
              fetching={fetching}
              onChange={onChange}
            />
          ) : undefined
        }
      >
        {insightsQuery.isPending ? (
          <Panel>
            <div className="o-load-line" role="status">
              <Spinner />
              <span>Loading your stored Search Console history</span>
            </div>
          </Panel>
        ) : insightsQuery.isError ? (
          <Panel>
            <SectionMessage
              icon={WarningIcon}
              tone="bad"
              title="Couldn't load Search Insights"
              actions={
                <Btn
                  size="sm"
                  pending={insightsQuery.isFetching}
                  icon={<ArrowClockwiseIcon aria-hidden />}
                  onClick={() => void insightsQuery.refetch()}
                >
                  Try again
                </Btn>
              }
            >
              {getStandardErrorMessage(insightsQuery.error)}
            </SectionMessage>
          </Panel>
        ) : !status ? null : (
          <>
            {status.connected ? (
              <SyncNotices projectId={projectId} status={status} sync={sync} />
            ) : (
              <GoogleConnectionCard
                provider="gsc"
                projectId={projectId}
                start
              />
            )}
            {insights ? (
              <InsightsOpenContext.Provider
                value={{ open: setDetail, current: detail }}
              >
                <InsightsBody
                  projectId={projectId}
                  insights={insights}
                  signups={signups}
                  engine={engine}
                  bing={bing}
                  filtered={hasFilterBingLacks(state)}
                  section={state.section}
                  metrics={state.metrics}
                  granularity={resolvedGranularity}
                  onMetrics={(metrics) => onChange({ metrics })}
                  onShowDays={() => onChange({ gran: "day" })}
                />
              </InsightsOpenContext.Provider>
            ) : status.connected ? (
              <Panel>
                <SectionMessage
                  icon={ClockCounterClockwiseIcon}
                  title="No history stored yet"
                >
                  The first sync fills the newest days first; insights appear as
                  soon as it writes them.
                </SectionMessage>
              </Panel>
            ) : null}
          </>
        )}
      </PageFrame>
      {insights ? (
        <InsightsDetailSheet
          target={detail}
          request={request}
          metrics={state.metrics}
          granularity={resolvedGranularity}
          onOpen={setDetail}
          onFilter={(target) => {
            setDetail(null);
            onChange(
              "page" in target
                ? { page: target.page, query: undefined }
                : { query: target.query, page: undefined },
            );
          }}
          onClose={() => setDetail(null)}
        />
      ) : null}
    </div>
  );
}
