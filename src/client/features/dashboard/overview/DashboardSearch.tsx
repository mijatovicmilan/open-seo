import { useState } from "react";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { PanelHead, SectionMessage } from "@/client/components/optic";
import { DashPanel, Ghost, PanelLink } from "@/client/features/dashboard/parts";
import { periodText } from "@/client/features/gsc-history/ChartPanel";
import type { MetricKey } from "@/client/features/gsc-history/searchSeries";
import type {
  HistoryStatus,
  Insights,
} from "@/client/features/gsc-history/types";
import { useSearchSignups } from "@/client/features/posthog/SearchSignups";
// Fork addition (FORK-CHANGES.md): Bing's clicks and impressions added in.
import { useBingSearch } from "@/client/features/bing/bingSearch";
import { SearchCardsAndChart } from "@/client/features/bing/SearchCardsAndChart";

// Fork feature (FORK-CHANGES.md): the dashboard's search numbers and chart,
// the same stored history, cards and chart as Search Insights.

export function DashboardSearch({
  projectId,
  status,
  insights,
  loading,
}: {
  projectId: string;
  status: HistoryStatus | undefined;
  insights: Insights | null;
  loading: boolean;
}) {
  const [metrics, setMetrics] = useState<MetricKey[]>([
    "clicks",
    "impressions",
  ]);
  const signups = useSearchSignups(projectId, insights, {});
  const bing = useBingSearch(projectId, insights);
  const link = (
    <PanelLink to="/p/$projectId/search-insights" params={{ projectId }}>
      Search Insights
    </PanelLink>
  );
  if (loading)
    return (
      // Held at the loaded card's height, so nothing below it moves when
      // the cards and chart land.
      <DashPanel id="search" title="Search" wide className="o-dash-search-hold">
        <div className="o-dash-body" aria-busy>
          <div className="o-dash-stats">
            {[64, 56, 72, 48].map((width, index) => (
              <div key={index} className="o-stat">
                <Ghost width={72} height={6} />
                <Ghost width={width} height={14} className="o-dash-ghost-v" />
              </div>
            ))}
          </div>
          <div className="o-dash-ghost-chart" />
        </div>
      </DashPanel>
    );
  if (!status?.connected || !insights) {
    return (
      <DashPanel id="search" title="Search" action={link} wide>
        <SectionMessage
          icon={MagnifyingGlassIcon}
          title="No search data yet"
          compact
        >
          {status?.connected
            ? "Search Console history is still syncing; the chart fills in when the first days are stored."
            : "Connect Search Console to see clicks, impressions and signups here."}
        </SectionMessage>
      </DashPanel>
    );
  }
  const joined =
    signups.data && !signups.data.unsupportedFilter ? signups.data : null;
  const { period } = insights;

  return (
    <SearchCardsAndChart
      projectId={projectId}
      insights={insights}
      signups={joined}
      bing={bing}
      metrics={metrics}
      onMetrics={setMetrics}
      // 28 days are always drawn by day.
      granularity="day"
      onShowDays={() => undefined}
      head={
        <PanelHead
          title="Search"
          count={`${periodText(period.current)}${period.previous ? ` vs ${periodText(period.previous)}` : ""}`}
          actions={link}
        />
      }
    />
  );
}
