import { FunnelSimpleIcon } from "@phosphor-icons/react";
import { Panel, SectionMessage } from "@/client/components/optic";
import {
  ChartPanel,
  periodText,
} from "@/client/features/gsc-history/ChartPanel";
import { MetricCards } from "@/client/features/gsc-history/MetricCards";
import type { MetricKey } from "@/client/features/gsc-history/searchSeries";
import type { Insights } from "@/client/features/gsc-history/types";
import {
  asBingInsights,
  BING_CARDS,
  type BingSearch,
} from "@/client/features/bing/bingSearch";
import {
  BingSourceNote,
  BingTermsSection,
} from "@/client/features/bing/BingSearchParts";

// Fork addition (FORK-CHANGES.md): Search Insights with the engine switch on
// Bing: Bing's totals, chart and top queries and pages for the period.

export function BingInsightsView({
  projectId,
  insights,
  bing,
  filtered,
  metrics,
  granularity,
  onMetrics,
  onShowDays,
}: {
  projectId: string;
  insights: Insights;
  bing: BingSearch;
  filtered: boolean;
  metrics: MetricKey[];
  granularity: "day" | "week" | "month";
  onMetrics: (metrics: MetricKey[]) => void;
  onShowDays: () => void;
}) {
  if (filtered) {
    return (
      <>
        <Panel>
          <SectionMessage
            icon={FunnelSimpleIcon}
            title="Bing has no numbers for these filters"
          >
            Bing can&apos;t be split by page, query, page type, country or
            device; clear the filters to see Bing.
          </SectionMessage>
        </Panel>
        <BingSourceNote bing={bing} filtered={false} />
      </>
    );
  }
  const view = asBingInsights(insights, bing);
  const picked = metrics.filter((key) => BING_CARDS.includes(key));
  const selected: MetricKey[] = picked.length
    ? picked
    : ["clicks", "impressions"];
  const { period } = view;
  return (
    <>
      <section
        className="o-panel o-thick o-cast o-area-search-performance"
        aria-label="Bing performance"
      >
        <MetricCards
          totals={view.totals}
          prevTotals={view.prevTotals}
          selected={selected}
          onChange={onMetrics}
          compareLabel={period.previous ? periodText(period.previous) : null}
          only={BING_CARDS}
        />
        <ChartPanel
          projectId={projectId}
          insights={view}
          metrics={selected}
          granularity={granularity}
          onShowDays={onShowDays}
        />
      </section>
      <p className="px-1 text-xs leading-[18px] text-(--o-ink-2)">
        Totals and the tables below cover {periodText(period.current)}
        {period.previous && (view.prevTotals?.impressions ?? 0) > 0
          ? `, compared with ${periodText(period.previous)}`
          : ""}
        . Bing reports its top queries and pages only, and its own Pacific days.
      </p>
      <BingTermsSection kind="query" rows={bing.queries} engine="bing" />
      <BingTermsSection kind="page" rows={bing.pages} engine="bing" />
      <BingSourceNote bing={bing} filtered={false} />
    </>
  );
}
