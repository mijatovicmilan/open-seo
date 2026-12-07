import { useMemo, useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  ArrowClockwiseIcon,
  ArrowSquareOutIcon,
  FunnelIcon as Filter,
  WarningIcon,
  XIcon,
} from "@phosphor-icons/react";
import {
  Btn,
  DataGrid,
  SectionMessage,
  Spinner,
  Switch,
  type GridColumn,
} from "@/client/components/optic";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/client/components/ui/sheet";
import { periodText } from "@/client/features/gsc-history/ChartPanel";
import { TimeSeriesChart } from "@/client/features/charts/TimeSeriesChart";
import { MetricCards } from "@/client/features/gsc-history/MetricCards";
import {
  buildChartPoints,
  chartStart,
  METRIC_KEYS,
  METRICS,
  type MetricKey,
} from "@/client/features/gsc-history/searchSeries";
import {
  InsightsOpenContext,
  KeyText,
  numberColumn,
  pathOf,
  useRowOpen,
} from "@/client/features/gsc-history/SearchInsightsSections";
import { TypePill } from "@/client/features/gsc-history/TypePill";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import {
  formatCount,
  formatPosition,
} from "@/client/features/search-performance/SearchPerformanceColumns";
import type { Insights } from "@/client/features/gsc-history/types";
import { safeHttpUrl } from "@/shared/safe-url";
import { getSearchInsights } from "@/serverFunctions/gscHistory";

// Fork feature (FORK-CHANGES.md): what Search Insights knows about one page
// or one query, opened from any table. Upstream's detail drawer (`sp-drawer`
// in the search-performance area styles).

export type InsightsTarget = { page: string } | { query: string };

type InsightsRequest = Parameters<typeof getSearchInsights>[0]["data"];

// The panel has Search Console data only; PostHog visits and signups stay
// on the page.
const PANEL_METRICS: MetricKey[] = ["clicks", "impressions", "ctr", "position"];

export function InsightsDetailSheet({
  target,
  request,
  metrics,
  granularity,
  onOpen,
  onFilter,
  onClose,
}: {
  target: InsightsTarget | null;
  /** The page's own request; the target replaces its page, query and type. */
  request: InsightsRequest;
  /** The page's chart metrics and granularity, so both charts start alike. */
  metrics: MetricKey[];
  granularity: "day" | "week" | "month";
  onOpen: (target: InsightsTarget) => void;
  onFilter: (target: InsightsTarget) => void;
  onClose: () => void;
}) {
  // Focus starts on the drawer, not on a metric toggle inside it.
  const focusRef = useRef<HTMLDivElement>(null);
  // The last target stays in the drawer while it slides closed.
  const [last, setLast] = useState(target);
  if (target && target !== last) setLast(target);
  const shown = target ?? last;
  return (
    <Sheet
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        showCloseButton={false}
        initialFocus={focusRef}
        className="o-area-search-performance sp-drawer o-thick"
      >
        <div ref={focusRef} tabIndex={-1} className="sp-drawer-focus" />
        {shown ? (
          <InsightsOpenContext.Provider value={{ open: onOpen, current: null }}>
            <header className="sp-drawer-head">
              <div className="sp-drawer-nav">
                <SheetDescription className="sp-eyebrow flex items-center gap-2">
                  {"page" in shown ? (
                    <>
                      Page
                      <TypePill url={shown.page} />
                    </>
                  ) : (
                    "Query"
                  )}
                </SheetDescription>
                <SheetClose
                  render={
                    <button
                      type="button"
                      className="o-btn o-btn-quiet o-sm o-icon-btn"
                      aria-label="Close"
                    />
                  }
                >
                  <XIcon aria-hidden />
                </SheetClose>
              </div>
              <SheetTitle className="sp-drawer-title">
                <TargetTitle target={shown} />
              </SheetTitle>
            </header>
            <div className="sp-drawer-body">
              <DetailBody
                // Its own partial-days switch and chart lines start from the
                // page's each time.
                key={"page" in shown ? `p:${shown.page}` : `q:${shown.query}`}
                target={shown}
                request={request}
                metrics={metrics}
                granularity={granularity}
              />
            </div>
            <footer className="sp-drawer-foot">
              <Btn
                size="sm"
                icon={<Filter aria-hidden />}
                onClick={() => onFilter(shown)}
              >
                Show only this {"page" in shown ? "page" : "query"} on Search
                Insights
              </Btn>
            </footer>
          </InsightsOpenContext.Provider>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function TargetTitle({ target }: { target: InsightsTarget }) {
  if ("query" in target) return target.query;
  const href = safeHttpUrl(target.page);
  if (!href) return pathOf(target.page);
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" title={href}>
      <span>{pathOf(target.page)}</span>
      <ArrowSquareOutIcon aria-hidden />
    </a>
  );
}

type DetailRow = Insights["detailRows"][number];

const getRowId = (row: DetailRow) => `${row.query}::${row.page}`;

const detailColumns = (isPage: boolean): GridColumn<DetailRow>[] => [
  {
    id: "key",
    header: isPage ? "Query" : "Page",
    width: "minmax(140px, 1fr)",
    cell: (row) =>
      isPage ? (
        <KeyText text={row.query} />
      ) : (
        <KeyText text={pathOf(row.page)} title={row.page} />
      ),
  },
  numberColumn("clicks", "Clicks", "72px", (row) => formatCount(row.clicks)),
  numberColumn(
    "impressions",
    "Impr.",
    "88px",
    (row) => formatCount(row.impressions),
    440,
  ),
  numberColumn("position", "Pos.", "64px", (row) =>
    formatPosition(row.position),
  ),
];

function DetailBody({
  target,
  request,
  metrics,
  granularity,
}: {
  target: InsightsTarget;
  request: InsightsRequest;
  metrics: MetricKey[];
  granularity: "day" | "week" | "month";
}) {
  // Only for this panel while it is open; nothing is saved.
  const [fresh, setFresh] = useState(Boolean(request.fresh));
  const [lines, setLines] = useState<MetricKey[]>(() => {
    const shown = PANEL_METRICS.filter((key) => metrics.includes(key));
    return shown.length > 0 ? shown : ["clicks", "impressions"];
  });
  const isPage = "page" in target;
  const detailRequest = {
    ...request,
    fresh: fresh || undefined,
    page: isPage ? target.page : undefined,
    query: "query" in target ? target.query : undefined,
    section: undefined,
  };
  const query = useQuery({
    queryKey: ["searchInsights", request.projectId, detailRequest],
    queryFn: () => getSearchInsights({ data: detailRequest }),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
  const insights = query.data?.data ?? null;
  const rows = insights?.detailRows ?? [];
  const rowOpen = useRowOpen(rows, getRowId, (row) =>
    isPage ? { query: row.query } : { page: row.page },
  );
  if (query.isPending) {
    return (
      <div className="o-load-line" role="status">
        <Spinner />
        <span>Loading from the stored history</span>
      </div>
    );
  }
  if (query.isError || !insights) {
    return (
      <SectionMessage
        compact
        icon={WarningIcon}
        tone={query.isError ? "bad" : "neutral"}
        title={
          query.isError
            ? `Couldn't load this ${isPage ? "page" : "query"}`
            : "No stored history yet"
        }
        actions={
          query.isError ? (
            <Btn
              size="sm"
              pending={query.isFetching}
              icon={<ArrowClockwiseIcon aria-hidden />}
              onClick={() => void query.refetch()}
            >
              Try again
            </Btn>
          ) : null
        }
      >
        {query.isError ? getStandardErrorMessage(query.error) : null}
      </SectionMessage>
    );
  }
  const { totals, prevTotals, period } = insights;
  return (
    <>
      <div className="flex items-center justify-between gap-4 px-6 pt-4 text-xs text-(--o-ink-2)">
        <div className="min-w-0 leading-[18px] tabular-nums">
          <div>{periodText(period.current)}</div>
          {prevTotals && period.previous ? (
            <div className="text-(--o-ink-3)">
              vs {periodText(period.previous)}
            </div>
          ) : null}
        </div>
        <label className="inline-flex shrink-0 cursor-pointer items-center gap-2.5">
          <Switch checked={fresh} onCheckedChange={setFresh} />
          Include partial days
        </label>
      </div>
      <MetricCards
        compact
        totals={totals}
        prevTotals={prevTotals}
        selected={lines}
        onChange={setLines}
        compareLabel={period.previous ? periodText(period.previous) : null}
        only={PANEL_METRICS}
      />
      <div className="sp-chart-wrap">
        <DetailChart
          insights={insights}
          metrics={lines}
          granularity={granularity}
        />
      </div>
      <section className="sp-related">
        <div className="sp-related-head">
          <h3 className="o-sub-title">
            {isPage ? "Queries for this page" : "Pages for this query"}
          </h3>
          <span className="o-hint">{rows.length}</span>
        </div>
        {rows.length === 0 ? (
          <p className="sp-related-empty">
            {isPage
              ? "No query is stored for this page in the period. Google hides rare queries; their clicks count in the totals above."
              : "No page is stored for this query in the period."}
          </p>
        ) : (
          <DataGrid
            label={isPage ? "Queries for this page" : "Pages for this query"}
            columns={detailColumns(isPage)}
            rows={rows}
            getRowId={getRowId}
            {...rowOpen}
          />
        )}
      </section>
    </>
  );
}

function DetailChart({
  insights,
  metrics,
  granularity,
}: {
  insights: Insights;
  metrics: MetricKey[];
  granularity: "day" | "week" | "month";
}) {
  const { period } = insights;
  const comparable =
    Boolean(period.previous) && (insights.prevTotals?.impressions ?? 0) > 0;
  const points = useMemo(
    () =>
      buildChartPoints({
        series: insights.series,
        annotations: [],
        granularity,
        from: chartStart(insights.series, insights.firstDataDay, granularity),
        hasCompare: comparable,
        firstDataDay: insights.firstDataDay,
      }),
    [insights, granularity, comparable],
  );
  const series = METRIC_KEYS.filter((key) => metrics.includes(key)).map(
    (key) => ({ key, metric: METRICS[key], color: METRICS[key].color }),
  );
  if (!insights.firstDataDay) {
    return (
      <div className="sp-chart-empty h-45">
        <b>No impressions in this period</b>
      </div>
    );
  }
  return <TimeSeriesChart points={points} series={series} height={180} />;
}
