import { useState } from "react";
import { sort } from "remeda";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { WarningIcon } from "@phosphor-icons/react";
import {
  DataGrid,
  type GridColumn,
  type GridSort,
} from "@/client/components/optic";
import {
  formatCount,
  formatCtr,
  formatPosition,
} from "@/client/features/search-performance/SearchPerformanceColumns";
import {
  InsightSection,
  KeyText,
  numberColumn,
  pathOf,
  typeColumn,
  useRowOpen,
} from "@/client/features/gsc-history/SearchInsightsSections";
import { pageSection } from "@/shared/pageSection";
import type { Insights } from "@/client/features/gsc-history/types";
import { getSearchSignups } from "@/serverFunctions/analyticsSource";

// Fork addition (FORK-CHANGES.md): Search Console clicks → PostHog visits
// from Google → signups, on the Search Insights page. Nothing shows for
// projects whose analytics source is not PostHog.

type SignupsResult = Awaited<ReturnType<typeof getSearchSignups>>;
type SignupsData = Extract<
  Extract<SignupsResult, { ok: true }>["value"],
  { available: true }
>;

export function useSearchSignups(
  projectId: string,
  insights: Insights | null,
  filter: {
    page?: string;
    query?: string;
    country?: string;
    device?: "desktop" | "mobile" | "tablet";
  },
) {
  const period = insights?.period;
  const request = period
    ? {
        projectId,
        current: period.current,
        previous: period.previous,
        chart: { start: period.current.start, end: period.chartEnd },
        page: filter.page || undefined,
        query: filter.query || undefined,
        country: filter.country || undefined,
        device: filter.device,
      }
    : null;
  const query = useQuery({
    queryKey: ["searchSignups", request],
    queryFn: () =>
      getSearchSignups({
        data: request ?? { projectId, current: { start: "", end: "" } },
      }),
    enabled: Boolean(request),
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
  });
  const result = query.data;
  const data: SignupsData | null =
    result?.ok && result.value.available ? result.value : null;
  return {
    data,
    error: result && !result.ok ? result.message : null,
    loading: query.isFetching,
  };
}

/** The Search Console series with Google visits and signups on each day
 *  (and its comparison day), for the chart. */
export function withSignupSeries(
  insights: Insights,
  data: SignupsData | null,
): Insights {
  if (!data || data.unsupportedFilter) return insights;
  const byDate = new Map(data.days.map((day) => [day.date, day]));
  const joined = (date: string) => ({
    visits: byDate.get(date)?.visits ?? 0,
    signups: byDate.get(date)?.signups ?? 0,
  });
  return {
    ...insights,
    series: insights.series.map((day) => ({
      ...day,
      ...joined(day.date),
      compare: day.compare
        ? { ...day.compare, ...joined(day.compare.date) }
        : null,
    })),
  };
}

type Row = SignupsData["pages"][number];
type SortKey =
  | "clicks"
  | "position"
  | "visits"
  | "visitsPerClick"
  | "signups"
  | "signupRate";

const dash = <span className="o-nil">–</span>;

const NUMBERS: Array<{
  key: SortKey;
  label: string;
  title: string;
  width: string;
  hideBelow?: number;
  format: (value: number) => string;
}> = [
  {
    key: "clicks",
    label: "Clicks",
    title: "Search Console clicks",
    width: "72px",
    format: formatCount,
  },
  {
    key: "position",
    label: "Pos.",
    title: "Average position",
    width: "64px",
    format: formatPosition,
  },
  {
    key: "visits",
    label: "Google visits",
    title: "PostHog visits from Google organic search",
    width: "108px",
    format: formatCount,
  },
  {
    key: "visitsPerClick",
    label: "Visits/click",
    title: "Google visits per Search Console click",
    width: "96px",
    hideBelow: 700,
    format: (value) => value.toFixed(2),
  },
  {
    key: "signups",
    label: "Key events",
    title: "Google visits with a key event",
    width: "92px",
    format: formatCount,
  },
  {
    key: "signupRate",
    label: "Key-event rate",
    title: "Google visits with a key event, per Google visit",
    width: "96px",
    format: formatCtr,
  },
];

const COLUMNS: GridColumn<Row>[] = [
  {
    id: "page",
    header: "Page",
    width: "minmax(200px, 1fr)",
    cell: (row) => <KeyText text={pathOf(row.page)} title={row.page} />,
  },
  typeColumn((row) => row.page, 960),
  ...NUMBERS.map((column) => ({
    ...numberColumn<Row>(
      column.key,
      column.label,
      column.width,
      (row) => {
        const value = row[column.key];
        return value === null ? dash : column.format(value);
      },
      column.hideBelow,
    ),
    sortable: true,
    help: column.title,
  })),
];

const getRowId = (row: Row) => row.page;

function isSortKey(field: string): field is SortKey {
  return NUMBERS.some((column) => column.key === field);
}

export function SearchSignupsSection({
  data,
  error,
  section,
}: {
  data: SignupsData | null;
  error: string | null;
  /** One page type: PostHog can't filter by it, so the rows are cut here. */
  section?: string;
}) {
  // Position: lower is better, so "descending" puts the best first.
  const [order, setOrder] = useState<GridSort>({
    field: "clicks",
    dir: "desc",
  });
  const pages = data
    ? section
      ? data.pages.filter((row) => pageSection(row.page) === section)
      : data.pages
    : [];
  const key = isSortKey(order.field) ? order.field : "clicks";
  const desc = order.dir === "desc";
  const rows = sort(pages, (a, b) => {
    const left = a[key];
    const right = b[key];
    if (left === null && right === null) return 0;
    if (left === null) return 1;
    if (right === null) return -1;
    const diff = key === "position" ? right - left : left - right;
    return (desc ? -diff : diff) || b.clicks - a.clicks;
  });
  const rowOpen = useRowOpen(rows, getRowId, (row) => ({ page: row.page }));
  if (error) {
    return (
      <div className="o-notice mt-0!" role="status">
        <WarningIcon aria-hidden />
        <span>Visits and signups from PostHog: {error}</span>
      </div>
    );
  }
  if (!data) return null;
  if (data.unsupportedFilter) {
    return (
      <p className="px-1 text-xs leading-[18px] text-(--o-ink-2)">
        Visits and signups from PostHog can&apos;t be split by{" "}
        {data.unsupportedFilter}; clear that filter to see them.
      </p>
    );
  }
  const keyEvents = data.source.keyEvents;

  return (
    <InsightSection
      title="From search to key events"
      why={`Search Console clicks per page, the visits PostHog counted from Google, and the signups they brought (a visit with ${keyEvents.length ? keyEvents.join(" or ") : "a key event; none is set in Settings → Integrations"}). Few visits per click means visitors leave before the page loads, or block analytics; a page with signups deserves more search traffic.`}
      count={rows.length}
      empty="No page had Search Console clicks or Google visits in this period."
    >
      <DataGrid
        label="From search to key events"
        columns={COLUMNS}
        rows={rows}
        getRowId={getRowId}
        sort={order}
        onSort={(field) =>
          setOrder((current) => ({
            field,
            dir:
              current.field === field && current.dir === "desc"
                ? "asc"
                : "desc",
          }))
        }
        {...rowOpen}
      />
      <div className="o-res-foot py-3">
        <span>
          Visits are PostHog sessions from Google organic search, by landing
          page, on Pacific-time days like Search Console&apos;s. On cookieless
          sites visits are estimates.
        </span>
      </div>
    </InsightSection>
  );
}
