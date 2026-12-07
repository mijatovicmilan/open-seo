import { periodText } from "@/client/features/gsc-history/ChartPanel";
import type { MetricKey } from "@/client/features/gsc-history/searchSeries";
import {
  CannibalizationTable,
  ChangesTable,
  CtrGapTable,
  InsightSection,
  NearPageOneTable,
  NewQueriesTable,
} from "@/client/features/gsc-history/SearchInsightsSections";
import { NewPagesTable } from "@/client/features/gsc-history/NewPagesTable";
import { HistorySourceNote } from "@/client/features/gsc-history/SyncStatusLine";
import type { Insights } from "@/client/features/gsc-history/types";
// Fork addition (FORK-CHANGES.md): PostHog visits and signups.
import {
  SearchSignupsSection,
  type useSearchSignups,
} from "@/client/features/posthog/SearchSignups";
// Fork addition (FORK-CHANGES.md): Bing Webmaster Tools beside Google.
import type {
  BingSearch,
  SearchEngine,
} from "@/client/features/bing/bingSearch";
import { SearchCardsAndChart } from "@/client/features/bing/SearchCardsAndChart";
import {
  BingSourceNote,
  BingTermsSection,
} from "@/client/features/bing/BingSearchParts";
import { BingInsightsView } from "@/client/features/bing/BingInsightsView";

// The panels of Search Insights under the scope bar: the summary, then the
// insight tables, for Google, Bing or both.

export function InsightsBody({
  projectId,
  insights,
  signups,
  engine,
  bing,
  filtered,
  section,
  metrics,
  granularity,
  onMetrics,
  onShowDays,
}: {
  projectId: string;
  insights: Insights;
  signups: ReturnType<typeof useSearchSignups>;
  engine: SearchEngine;
  bing: BingSearch | null;
  filtered: boolean;
  section?: string;
  metrics: MetricKey[];
  granularity: "day" | "week" | "month";
  onMetrics: (metrics: MetricKey[]) => void;
  onShowDays: () => void;
}) {
  if (engine === "bing" && bing) {
    return (
      <BingInsightsView
        projectId={projectId}
        insights={insights}
        bing={bing}
        filtered={filtered}
        metrics={metrics}
        granularity={granularity}
        onMetrics={onMetrics}
        onShowDays={onShowDays}
      />
    );
  }
  const { period, changes } = insights;
  // "All": Bing's clicks and impressions join Google's, unless a filter
  // Bing can't apply is on.
  const withBing = engine === "all" && bing && !filtered ? bing : null;
  // PostHog can't split by page type: its totals and chart lines stay off.
  const joined =
    signups.data && !signups.data.unsupportedFilter && !section
      ? signups.data
      : null;
  const curveNote =
    insights.ctrCurve.source === "site"
      ? "your site's own median CTR per position"
      : insights.ctrCurve.source === "mixed"
        ? "your site's median CTR where it has enough data, an industry curve elsewhere"
        : "an industry CTR curve (not enough data of your own yet)";

  return (
    <>
      <SearchCardsAndChart
        projectId={projectId}
        insights={insights}
        signups={joined}
        bing={withBing}
        metrics={metrics}
        granularity={granularity}
        onMetrics={onMetrics}
        onShowDays={onShowDays}
      />

      <p className="px-1 text-xs leading-[18px] text-(--o-ink-2)">
        Totals and the tables below cover {periodText(period.current)}
        {period.current.end > period.settledEnd
          ? ", partial days included"
          : ""}
        {period.previous && (insights.prevTotals?.impressions ?? 0) > 0
          ? `, compared with ${periodText(period.previous)}`
          : ""}
        . Table rows need {insights.minImpressions}+ impressions. Days and times
        are in Pacific time, as Google counts them.
      </p>

      <SearchSignupsSection
        data={signups.data}
        error={signups.error}
        section={section}
      />

      <div className="grid gap-(--o-gap) xl:grid-cols-2">
        <InsightSection
          title="Rising pages"
          why="Pages gaining clicks. See which queries carry them and strengthen those pages: internal links, fresher content."
          count={changes.rising.length}
          empty="No page gained clicks or impressions against the previous period."
        >
          <ChangesTable rows={changes.rising} direction="up" />
        </InsightSection>
        <InsightSection
          title="Falling pages"
          why="Pages losing clicks. Check the queries that dropped, then the page: content, title, a competitor, or a technical change."
          count={changes.falling.length}
          empty="No page lost clicks or impressions against the previous period."
        >
          <ChangesTable rows={changes.falling} direction="down" />
        </InsightSection>
      </div>

      {withBing ? (
        <>
          <BingTermsSection kind="query" rows={withBing.queries} engine="all" />
          <BingTermsSection kind="page" rows={withBing.pages} engine="all" />
        </>
      ) : null}

      <InsightSection
        title="New queries"
        why="Queries that first brought impressions in this period. Make sure the page answers them, or give them a page of their own."
        count={insights.newQueries.length}
        empty={
          insights.hasNewBaseline
            ? "No new queries in this period."
            : "Needs at least 28 days of stored history before the period to tell new queries apart."
        }
      >
        <NewQueriesTable rows={insights.newQueries} />
      </InsightSection>

      <InsightSection
        title="Near page one"
        why="Queries whose best page averages position 8 to 20. A content or internal-link push here moves real traffic; 'At #3' estimates the extra clicks."
        count={insights.nearPageOne.length}
        empty="No query sits at positions 8 to 20 with enough impressions."
      >
        <NearPageOneTable rows={insights.nearPageOne} />
      </InsightSection>

      <InsightSection
        title="CTR below expected"
        why={`Page-one results clicked far less than ${curveNote} predicts. Rewrite the title and description to match the query.`}
        count={insights.ctrGaps.length}
        empty="No page-one result has a CTR well below the expected curve."
      >
        <CtrGapTable rows={insights.ctrGaps} />
      </InsightSection>

      <InsightSection
        title="Cannibalization"
        why="Queries where two or more of your pages split the impressions. Flips count days the ranking page changed. Merge, redirect or differentiate the pages."
        count={insights.cannibalization.length}
        empty="No query is split between pages."
      >
        <CannibalizationTable rows={insights.cannibalization} />
      </InsightSection>

      <InsightSection
        title="New pages"
        why="Pages that first got impressions in the last 90 days and how they grow week by week. A flat line after a month needs links or a better match to search intent."
        count={insights.newPages.length}
        empty="No page first appeared in the last 90 days of stored history."
      >
        <NewPagesTable rows={insights.newPages} />
      </InsightSection>

      <HistorySourceNote />
      {engine === "all" && bing ? (
        <BingSourceNote bing={bing} filtered={filtered} />
      ) : null}
    </>
  );
}
