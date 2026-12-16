import { useMemo, useState } from "react";
import { sort as sortBy } from "remeda";
import { LinkIcon, ListBulletsIcon } from "@phosphor-icons/react";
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
import {
  conversion,
  STORE_LABEL,
  type StoreCampaignRow,
  type StoreSourceRow,
} from "./storesQueries";

// Seenly growth hub, Stores (fork feature, see FORK-CHANGES.md): where store
// visitors came from, and which site pages (by campaign) sent them.

const PAGE_SIZE = 25;

type Row = StoreSourceRow | StoreCampaignRow;

function percent(value: number | null): string {
  return value === null ? "–" : `${(value * 100).toFixed(1)}%`;
}

function sortValue(row: Row, field: string): number {
  if (field === "conversion")
    return conversion(row.downloads, row.pageViews) ?? -1;
  if (field === "pageViews") return row.pageViews ?? -1;
  return row.downloads ?? -1;
}

function metricColumns<T extends Row>(): GridColumn<T>[] {
  return [
    {
      id: "pageViews",
      header: "Page views",
      help: "App Store product page views; Google Play store listing visitors.",
      cell: (row) => fmtInt(row.pageViews),
      width: "112px",
      align: "end",
      sortable: true,
    },
    {
      id: "downloads",
      header: "Downloads",
      help: "App Store first-time downloads; Google Play store listing acquisitions.",
      cell: (row) => fmtInt(row.downloads),
      width: "112px",
      align: "end",
      sortable: true,
    },
    {
      id: "conversion",
      header: "Conversion",
      help: "Downloads per page view.",
      cell: (row) => percent(conversion(row.downloads, row.pageViews)),
      width: "104px",
      align: "end",
      sortable: true,
      hideBelow: 560,
    },
  ];
}

function useSortedPage<T extends Row>(rows: T[]) {
  const [sort, setSort] = useState<GridSort>({
    field: "downloads",
    dir: "desc",
  });
  const [page, setPage] = useState(1);
  const sorted = useMemo(() => {
    const sign = sort.dir === "desc" ? -1 : 1;
    return sortBy(
      rows,
      (a, b) => sign * (sortValue(a, sort.field) - sortValue(b, sort.field)),
    );
  }, [rows, sort]);
  const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  return {
    sort,
    onSort: (field: string) => {
      setSort((prev) => ({
        field,
        dir: prev.field === field && prev.dir === "desc" ? "asc" : "desc",
      }));
      setPage(1);
    },
    rows: sorted.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE),
    pager: <Pager page={current} pageCount={pageCount} onPage={setPage} />,
  };
}

const storeColumn = <T extends Row>(): GridColumn<T> => ({
  id: "store",
  header: "Store",
  cell: (row) => STORE_LABEL[row.store],
  width: "120px",
  hideBelow: 640,
});

export function SourcesTable({ rows }: { rows: StoreSourceRow[] | undefined }) {
  const table = useSortedPage(rows ?? []);
  const columns: GridColumn<StoreSourceRow>[] = [
    {
      id: "source",
      header: "Source",
      cell: (row) => row.sourceType || "Unknown",
      width: "minmax(120px, 1fr)",
    },
    {
      id: "referrer",
      header: "Referrer",
      help: "The referring app or website (App Store), or the UTM source (Google Play).",
      cell: (row) => row.referrer || "–",
      width: "minmax(140px, 1fr)",
      hideBelow: 560,
    },
    storeColumn(),
    ...metricColumns<StoreSourceRow>(),
  ];
  return (
    <Panel>
      <PanelHead
        title="Sources"
        count={rows ? fmtInt(rows.length) : undefined}
      />
      {rows && rows.length === 0 ? (
        <SectionMessage
          compact
          divider
          icon={ListBulletsIcon}
          title="No sources in this range"
        />
      ) : (
        <>
          <DataGrid
            label="Store sources"
            columns={columns}
            rows={table.rows}
            getRowId={(row) => `${row.store}|${row.sourceType}|${row.referrer}`}
            sort={table.sort}
            onSort={table.onSort}
            loading={!rows}
          />
          {table.pager}
        </>
      )}
    </Panel>
  );
}

export function CampaignsTable({
  rows,
}: {
  rows: StoreCampaignRow[] | undefined;
}) {
  const table = useSortedPage(rows ?? []);
  const columns: GridColumn<StoreCampaignRow>[] = [
    {
      id: "campaign",
      header: "Campaign",
      cell: (row) => row.campaign,
      width: "minmax(120px, 1fr)",
    },
    {
      id: "page",
      header: "Site page",
      help: "The page whose slug the campaign carries, from the site's sitemap.",
      cell: (row) =>
        row.path ?? <span className="text-(--o-ink-3)">No matching page</span>,
      width: "minmax(160px, 1.4fr)",
      hideBelow: 560,
    },
    storeColumn(),
    ...metricColumns<StoreCampaignRow>(),
  ];
  return (
    <Panel>
      <PanelHead
        title="Campaigns"
        count={rows ? fmtInt(rows.length) : undefined}
      />
      {rows && rows.length === 0 ? (
        <SectionMessage
          compact
          divider
          icon={LinkIcon}
          title="No campaign traffic in this range"
        >
          Tag the site&rsquo;s store links with the page&rsquo;s slug (ct= on
          App Store links, utm_campaign= in the Google Play referrer) so
          downloads join back to the page that sent them.
        </SectionMessage>
      ) : (
        <>
          <DataGrid
            label="Store campaigns"
            columns={columns}
            rows={table.rows}
            getRowId={(row) => `${row.store}|${row.campaign}`}
            sort={table.sort}
            onSort={table.onSort}
            loading={!rows}
          />
          {table.pager}
        </>
      )}
    </Panel>
  );
}
