import type { ReactNode } from "react";
import {
  ChartPanel,
  periodText,
} from "@/client/features/gsc-history/ChartPanel";
import { MetricCards } from "@/client/features/gsc-history/MetricCards";
import type { MetricKey } from "@/client/features/gsc-history/searchSeries";
import type { Insights } from "@/client/features/gsc-history/types";
import { withSignupSeries } from "@/client/features/posthog/SearchSignups";
import {
  type BingSearch,
  combinedTotals,
  COMBINED_CARD_NAMES,
  COMBINED_CHART_NAMES,
  withBingLines,
  withBingSeries,
} from "@/client/features/bing/bingSearch";

// Fork addition (FORK-CHANGES.md): the metric cards and chart of Search
// Insights and the dashboard: Google's, with PostHog's visits and signups
// when joined and Bing's clicks and impressions when given. One Optic panel,
// tiles over the chart, like upstream's GSC Insights summary.

type Signups = Parameters<typeof withSignupSeries>[1];

export function SearchCardsAndChart({
  projectId,
  insights,
  signups,
  bing,
  metrics,
  granularity,
  onMetrics,
  onShowDays,
  head,
}: {
  projectId: string;
  insights: Insights;
  signups: Signups;
  bing: BingSearch | null;
  metrics: MetricKey[];
  granularity: "day" | "week" | "month";
  onMetrics: (metrics: MetricKey[]) => void;
  onShowDays: () => void;
  /** A PanelHead above the tiles (the dashboard's). */
  head?: ReactNode;
}) {
  const { period } = insights;
  const combined = bing ? combinedTotals(insights, bing) : null;
  const series = withSignupSeries(insights, signups);
  return (
    <section
      className="o-panel o-thick o-cast o-area-search-performance"
      aria-label="Search performance"
    >
      {head}
      <MetricCards
        totals={{
          ...(combined?.totals ?? insights.totals),
          ...signups?.totals,
        }}
        prevTotals={
          insights.prevTotals
            ? {
                ...(combined?.prevTotals ?? insights.prevTotals),
                ...signups?.prevTotals,
              }
            : null
        }
        selected={metrics}
        onChange={onMetrics}
        compareLabel={period.previous ? periodText(period.previous) : null}
        names={combined ? COMBINED_CARD_NAMES : undefined}
        breakdown={combined?.breakdown}
      />
      <ChartPanel
        projectId={projectId}
        insights={bing ? withBingSeries(series, bing) : series}
        metrics={bing ? withBingLines(metrics) : metrics}
        names={bing ? COMBINED_CHART_NAMES : undefined}
        granularity={granularity}
        onShowDays={onShowDays}
      />
    </section>
  );
}
