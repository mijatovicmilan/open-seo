import { createContext, useContext, type ReactNode } from "react";
import {
  ArrowDownRightIcon as ArrowDownRight,
  ArrowUpRightIcon as ArrowUpRight,
} from "@phosphor-icons/react";
import { cn } from "cn";
import {
  DataGrid,
  Panel,
  PanelHead,
  SectionMessage,
  type GridColumn,
} from "@/client/components/optic";
import {
  formatCount,
  formatCtr,
  formatPosition,
} from "@/client/features/search-performance/SearchPerformanceColumns";
import { formatDay } from "@/client/features/gsc-history/annotationStyles";
import type { InsightsTarget } from "@/client/features/gsc-history/InsightsDetailSheet";
import type { Insights } from "@/client/features/gsc-history/types";
import { TypePill } from "@/client/features/gsc-history/TypePill";

/** Clicking a row, page or query in any table opens its details panel;
 *  the open one is the table's current row. */
export const InsightsOpenContext = createContext<{
  open: (target: InsightsTarget) => void;
  current: InsightsTarget | null;
} | null>(null);

function sameTarget(a: InsightsTarget, b: InsightsTarget) {
  return "page" in a
    ? "page" in b && a.page === b.page
    : "query" in b && a.query === b.query;
}

/** DataGrid props that open a row's page or query in the details panel. */
export function useRowOpen<T>(
  rows: T[],
  getRowId: (row: T) => string,
  target: (row: T) => InsightsTarget,
): { onRowOpen?: (row: T) => void; currentRowId?: string | null } {
  const context = useContext(InsightsOpenContext);
  if (!context) return {};
  const { open, current } = context;
  const currentRow = current
    ? rows.find((row) => sameTarget(target(row), current))
    : undefined;
  return {
    onRowOpen: (row) => open(target(row)),
    currentRowId: currentRow ? getRowId(currentRow) : null,
  };
}

export function pathOf(url: string) {
  try {
    const parsed = new URL(url);
    return `${parsed.pathname}${parsed.search}` || "/";
  } catch {
    return url;
  }
}

/** The row's own query or page, in the row's first column. */
export function KeyText({ text, title }: { text: string; title?: string }) {
  return (
    <span
      className="block truncate font-medium text-(--o-ink)"
      title={title ?? text}
    >
      {text}
    </span>
  );
}

/** A page beside the row's query: its path, which opens the page itself. */
export function PageCell({ url }: { url: string | null }) {
  const context = useContext(InsightsOpenContext);
  if (!url) return <span className="o-nil">–</span>;
  const label = pathOf(url);
  if (!context) {
    return (
      <span title={url} className="block truncate text-(--o-ink-2)">
        {label}
      </span>
    );
  }
  return (
    <button
      type="button"
      title={url}
      onClick={(event) => {
        // The row opens its query; this opens the page.
        event.stopPropagation();
        context.open({ page: url });
      }}
      className="block max-w-full truncate rounded-(--o-r-xs) text-left text-(--o-ink-2) outline-none hover:text-(--o-accent-text) focus-visible:outline-2 focus-visible:outline-(--o-focus)"
    >
      {label}
    </button>
  );
}

/** A signed whole-number change in the good or bad colour. */
function SignedChange({ value }: { value: number }) {
  if (value === 0) return <span className="text-(--o-ink-3)">0</span>;
  return (
    <span className={value > 0 ? "text-(--o-good)" : "text-(--o-bad)"}>
      {value > 0 ? "+" : "−"}
      {formatCount(Math.abs(value))}
    </span>
  );
}

export function InsightSection({
  title,
  why,
  count,
  empty,
  children,
}: {
  title: string;
  why: string;
  count: number;
  empty: string;
  children: ReactNode;
}) {
  return (
    <Panel className="min-w-0">
      <PanelHead title={title} count={count} />
      <p className="-mt-1 px-5 pb-3.5 text-xs leading-[18px] text-(--o-ink-2)">
        {why}
      </p>
      {count === 0 ? (
        <SectionMessage compact divider title={empty} />
      ) : (
        children
      )}
    </Panel>
  );
}

export const typeColumn = <T,>(
  page: (row: T) => string | null,
  hideBelow: number,
): GridColumn<T> => ({
  id: "type",
  header: "Type",
  width: "120px",
  hideBelow,
  cell: (row) => {
    const url = page(row);
    return url ? <TypePill url={url} /> : <span className="o-nil">–</span>;
  },
});

export const numberColumn = <T,>(
  id: string,
  header: string,
  width: string,
  cell: (row: T) => ReactNode,
  hideBelow?: number,
): GridColumn<T> => ({ id, header, width, align: "end", cell, hideBelow });

type ChangeRow = Insights["changes"]["rising"][number];

const sign = (value: number) => (value > 0 ? "+" : "");

function driverText(driver: ChangeRow["drivers"][number]) {
  const clicks = driver.clicks - driver.prevClicks;
  const impressions = driver.impressions - driver.prevImpressions;
  return clicks !== 0
    ? `${driver.query} (${sign(clicks)}${formatCount(clicks)} clicks)`
    : `${driver.query} (${sign(impressions)}${formatCount(impressions)} impr.)`;
}

const changeRowId = (row: ChangeRow) => row.page;

export function ChangesTable({
  rows,
  direction,
}: {
  rows: ChangeRow[];
  direction: "up" | "down";
}) {
  const Icon = direction === "up" ? ArrowUpRight : ArrowDownRight;
  const columns: GridColumn<ChangeRow>[] = [
    {
      id: "page",
      header: "Page",
      width: "minmax(160px, 1fr)",
      cell: (row) => (
        <span className="flex min-w-0 items-center gap-1.5">
          <Icon
            aria-hidden
            className={cn(
              "size-3.5 shrink-0",
              direction === "up" ? "text-(--o-good)" : "text-(--o-bad)",
            )}
          />
          <KeyText text={pathOf(row.page)} title={row.page} />
        </span>
      ),
    },
    typeColumn((row) => row.page, 600),
    numberColumn("clicks", "Clicks", "72px", (row) => formatCount(row.clicks)),
    numberColumn("change", "Change", "76px", (row) => (
      <SignedChange value={row.clicks - row.prevClicks} />
    )),
    numberColumn(
      "impressions",
      "Impr. change",
      "104px",
      (row) => <SignedChange value={row.impressions - row.prevImpressions} />,
      480,
    ),
    {
      id: "drivers",
      header: "Driven by",
      width: "minmax(160px, 260px)",
      hideBelow: 900,
      cell: (row) => {
        const text = row.drivers.map(driverText).join(", ");
        return text ? (
          <span className="text-xs text-(--o-ink-2)" title={text}>
            {text}
          </span>
        ) : (
          <span className="o-nil">–</span>
        );
      },
    },
  ];
  return (
    <DataGrid
      label={direction === "up" ? "Rising pages" : "Falling pages"}
      columns={columns}
      rows={rows}
      getRowId={changeRowId}
      {...useRowOpen(rows, changeRowId, (row) => ({ page: row.page }))}
    />
  );
}

type QueryRow = { query: string; page: string | null };

const queryRowId = (row: { query: string }) => row.query;

/** Query, then the page that ranks for it, then the page's type. */
function queryColumns<T extends QueryRow>(pageHeader: string): GridColumn<T>[] {
  return [
    {
      id: "query",
      header: "Query",
      width: "minmax(160px, 1fr)",
      cell: (row) => <KeyText text={row.query} />,
    },
    {
      id: "page",
      header: pageHeader,
      width: "minmax(140px, 1fr)",
      hideBelow: 640,
      cell: (row) => <PageCell url={row.page} />,
    },
    typeColumn((row) => row.page, 900),
  ];
}

function QueryGrid<T extends QueryRow>({
  label,
  rows,
  columns,
  getRowId = queryRowId,
}: {
  label: string;
  rows: T[];
  columns: GridColumn<T>[];
  getRowId?: (row: T) => string;
}) {
  return (
    <DataGrid
      label={label}
      columns={columns}
      rows={rows}
      getRowId={getRowId}
      {...useRowOpen(rows, getRowId, (row) => ({ query: row.query }))}
    />
  );
}

export function NewQueriesTable({ rows }: { rows: Insights["newQueries"] }) {
  type Row = (typeof rows)[number];
  return (
    <QueryGrid
      label="New queries"
      rows={rows}
      columns={[
        ...queryColumns<Row>("Best page"),
        {
          id: "first",
          header: "First seen",
          width: "112px",
          hideBelow: 760,
          cell: (row) => formatDay(row.firstDate),
        },
        numberColumn("impressions", "Impr.", "80px", (row: Row) =>
          formatCount(row.impressions),
        ),
        numberColumn("clicks", "Clicks", "72px", (row: Row) =>
          formatCount(row.clicks),
        ),
        numberColumn("position", "Pos.", "64px", (row: Row) =>
          formatPosition(row.position),
        ),
      ]}
    />
  );
}

export function NearPageOneTable({ rows }: { rows: Insights["nearPageOne"] }) {
  type Row = (typeof rows)[number];
  return (
    <QueryGrid
      label="Near page one"
      rows={rows}
      columns={[
        ...queryColumns<Row>("Best page"),
        numberColumn("position", "Pos.", "64px", (row: Row) =>
          formatPosition(row.position),
        ),
        numberColumn("impressions", "Impr.", "80px", (row: Row) =>
          formatCount(row.impressions),
        ),
        numberColumn("clicks", "Clicks", "72px", (row: Row) =>
          formatCount(row.clicks),
        ),
        numberColumn("potential", "At #3", "76px", (row: Row) => (
          <span className="text-(--o-good)">
            +{formatCount(row.potentialClicks)}
          </span>
        )),
      ]}
    />
  );
}

export function CtrGapTable({ rows }: { rows: Insights["ctrGaps"] }) {
  type Row = (typeof rows)[number];
  return (
    <QueryGrid
      label="CTR below expected"
      rows={rows}
      getRowId={(row) => `${row.query}::${row.page}`}
      columns={[
        ...queryColumns<Row>("Page"),
        numberColumn("position", "Pos.", "64px", (row: Row) =>
          formatPosition(row.position),
        ),
        numberColumn("ctr", "CTR", "72px", (row: Row) => formatCtr(row.ctr)),
        numberColumn("expected", "Expected", "84px", (row: Row) =>
          formatCtr(row.expectedCtr),
        ),
        numberColumn("gap", "Click gap", "84px", (row: Row) => (
          <span className="text-(--o-bad)">{formatCount(row.clickGap)}</span>
        )),
      ]}
    />
  );
}

export function CannibalizationTable({
  rows,
}: {
  rows: Insights["cannibalization"];
}) {
  type Row = (typeof rows)[number];
  const columns: GridColumn<Row>[] = [
    {
      id: "query",
      header: "Query",
      width: "minmax(160px, 1fr)",
      cell: (row) => <KeyText text={row.query} />,
    },
    numberColumn("impressions", "Impr.", "80px", (row) =>
      formatCount(row.impressions),
    ),
    {
      id: "pages",
      header: "Competing pages (share, position)",
      width: "minmax(240px, 2fr)",
      cell: (row) =>
        row.pages.map((page) => (
          <div key={page.page} className="flex min-w-0 items-center gap-2">
            <PageCell url={page.page} />
            <TypePill url={page.page} />
            <span className="shrink-0 text-xs text-(--o-ink-3) tabular-nums">
              {Math.round(page.share * 100)}%, #{formatPosition(page.position)}
            </span>
          </div>
        )),
    },
    numberColumn("flips", "Flips", "64px", (row) => (
      <span className={row.flips > 0 ? "font-medium text-(--o-warn)" : ""}>
        {row.flips}
      </span>
    )),
  ];
  return (
    // Each row lists its competing pages, one per line.
    <div className="[&_.o-tbody_.o-row]:h-auto! [&_.o-tbody_.o-row]:min-h-(--o-row) [&_.o-tbody_.o-row]:py-2!">
      <DataGrid
        label="Cannibalization"
        columns={columns}
        rows={rows}
        getRowId={queryRowId}
        {...useRowOpen(rows, queryRowId, (row) => ({ query: row.query }))}
      />
    </div>
  );
}
