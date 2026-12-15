import { sort } from "remeda";
import { useMemo, useState } from "react";
import {
  DataGrid,
  fmtInt,
  Pager,
  Panel,
  PanelHead,
  SectionMessage,
  type GridColumn,
  type GridSort,
} from "@/client/components/optic";
import { FileTextIcon } from "@phosphor-icons/react";
import { AI_CHANNEL } from "@/types/schemas/hub-traffic";
import {
  CHANNEL_COLORS,
  OTHER_COLOR,
  percent,
  type TrafficOverview,
} from "./trafficQueries";

// Seenly growth hub, Traffic (fork feature, see FORK-CHANGES.md): sessions
// per landing page and the channels they came from.

type PageRow = TrafficOverview["pages"][number];

const PAGE_SIZE = 25;

function sessionsIn(row: PageRow, channel: string) {
  return row.channels[channel] ?? 0;
}

function ChannelMix({ row }: { row: PageRow }) {
  const named = CHANNEL_COLORS.map((entry) => ({
    ...entry,
    sessions: sessionsIn(row, entry.channel),
  }));
  const other =
    row.sessions - named.reduce((total, entry) => total + entry.sessions, 0);
  const parts = [
    ...named,
    { channel: "Other", color: OTHER_COLOR, sessions: other },
  ].filter((part) => part.sessions > 0);
  const label = parts
    .map((part) => `${part.channel} ${percent(part.sessions, row.sessions)}`)
    .join(", ");
  return (
    <span
      className="flex h-2 w-full overflow-hidden rounded-full bg-(--o-fill)"
      role="img"
      aria-label={label}
      title={label}
    >
      {parts.map((part) => (
        <span
          key={part.channel}
          style={{
            width: `${(part.sessions / row.sessions) * 100}%`,
            background: part.color,
          }}
        />
      ))}
    </span>
  );
}

const count = (value: number) =>
  value > 0 ? fmtInt(value) : <span className="text-(--o-ink-3)">–</span>;

const COLUMNS: GridColumn<PageRow>[] = [
  {
    id: "path",
    header: "Landing page",
    width: "minmax(140px, 1fr)",
    cell: (row) => (
      <span className="block truncate" title={row.path}>
        {row.path}
      </span>
    ),
  },
  {
    id: "mix",
    header: "Channel mix",
    width: "minmax(120px, 200px)",
    hideBelow: 720,
    help: "Share of the page's sessions per channel.",
    cell: (row) => <ChannelMix row={row} />,
  },
  {
    id: "sessions",
    header: "Sessions",
    width: "96px",
    align: "end",
    sortable: true,
    cell: (row) => fmtInt(row.sessions),
  },
  {
    id: "ai",
    header: "AI assistants",
    width: "112px",
    align: "end",
    sortable: true,
    help: "Sessions that came from an AI assistant (by referrer or utm_source).",
    cell: (row) => count(sessionsIn(row, AI_CHANNEL)),
  },
  {
    id: "search",
    header: "Organic search",
    width: "120px",
    align: "end",
    hideBelow: 560,
    cell: (row) => count(sessionsIn(row, "Organic Search")),
  },
  {
    id: "direct",
    header: "Direct",
    width: "88px",
    align: "end",
    hideBelow: 900,
    cell: (row) => count(sessionsIn(row, "Direct")),
  },
];

export function PagesPanel({
  overview,
  loading,
}: {
  overview: TrafficOverview | undefined;
  loading: boolean;
}) {
  const [order, setOrder] = useState<GridSort>({
    field: "sessions",
    dir: "desc",
  });
  const [page, setPage] = useState(1);
  const rows = useMemo(() => {
    const value = (row: PageRow) =>
      order.field === "ai" ? sessionsIn(row, AI_CHANNEL) : row.sessions;
    const sign = order.dir === "desc" ? -1 : 1;
    return sort(
      overview?.pages ?? [],
      (a, b) => sign * (value(a) - value(b)) || a.path.localeCompare(b.path),
    );
  }, [overview, order]);
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const shown = overview?.pages.length ?? 0;

  return (
    <Panel labelledBy="traffic-pages">
      <PanelHead
        id="traffic-pages"
        title="Landing pages"
        count={
          overview
            ? shown < overview.pageCount
              ? `top ${fmtInt(shown)} of ${fmtInt(overview.pageCount)}`
              : fmtInt(overview.pageCount)
            : null
        }
        actions={
          <Pager page={current} pageCount={pageCount} onPage={setPage} />
        }
      />
      {overview && rows.length === 0 ? (
        <SectionMessage
          icon={FileTextIcon}
          title="No visits in this range"
          divider
        >
          PostHog recorded no page views on this site in these days.
        </SectionMessage>
      ) : (
        <DataGrid
          label="Landing pages"
          columns={COLUMNS}
          rows={rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)}
          getRowId={(row) => row.path}
          sort={order}
          onSort={(field) => {
            setOrder((prev) => ({
              field,
              dir: prev.field === field && prev.dir === "desc" ? "asc" : "desc",
            }));
            setPage(1);
          }}
          loading={loading ? 6 : false}
        />
      )}
    </Panel>
  );
}
