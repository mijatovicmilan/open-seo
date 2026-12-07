import { DataGrid, type GridColumn } from "@/client/components/optic";
import { formatDay } from "@/client/features/gsc-history/annotationStyles";
import {
  KeyText,
  numberColumn,
  pathOf,
  typeColumn,
  useRowOpen,
} from "@/client/features/gsc-history/SearchInsightsSections";
import type { Insights } from "@/client/features/gsc-history/types";
import { formatCount } from "@/client/features/search-performance/SearchPerformanceColumns";

// The New pages table of Search Insights, with a weekly impressions
// sparkline per page.

type Row = Insights["newPages"][number];

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const maxValue = Math.max(...values, 1);
  const width = 80;
  const height = 20;
  const step = width / (values.length - 1);
  const points = values
    .map(
      (v, i) =>
        `${(i * step).toFixed(1)},${(height - (v / maxValue) * height).toFixed(1)}`,
    )
    .join(" ");
  return (
    <svg
      width={width}
      height={height}
      aria-hidden
      className="shrink-0 text-(--o-info)"
    >
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
      />
    </svg>
  );
}

const COLUMNS: GridColumn<Row>[] = [
  {
    id: "page",
    header: "Page",
    width: "minmax(200px, 1fr)",
    cell: (row) => <KeyText text={pathOf(row.page)} title={row.page} />,
  },
  typeColumn((row) => row.page, 720),
  {
    id: "first",
    header: "First impressions",
    width: "132px",
    hideBelow: 820,
    cell: (row) => formatDay(row.firstDate),
  },
  numberColumn("impressions", "Impr.", "80px", (row) =>
    formatCount(row.impressions),
  ),
  numberColumn("clicks", "Clicks", "72px", (row) => formatCount(row.clicks)),
  {
    id: "weekly",
    header: "Weekly impressions",
    width: "148px",
    hideBelow: 560,
    cell: (row) => (
      <span className="flex items-center gap-2">
        <Sparkline values={row.weeklyImpressions} />
        <span className="text-xs text-(--o-ink-3)">
          {row.weeklyImpressions.length} wk
        </span>
      </span>
    ),
  },
];

const getRowId = (row: Row) => row.page;

export function NewPagesTable({ rows }: { rows: Row[] }) {
  return (
    <DataGrid
      label="New pages"
      columns={COLUMNS}
      rows={rows}
      getRowId={getRowId}
      {...useRowOpen(rows, getRowId, (row) => ({ page: row.page }))}
    />
  );
}
