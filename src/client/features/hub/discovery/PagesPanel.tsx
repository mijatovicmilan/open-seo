import { useMemo, useState } from "react";
import { sort } from "remeda";
import { FilesIcon, MagnifyingGlassIcon } from "@phosphor-icons/react";
import {
  Btn,
  DataGrid,
  fmtInt,
  Pager,
  Panel,
  PanelHead,
  SectionMessage,
  Seg,
  type GridColumn,
  type GridSort,
} from "@/client/components/optic";
import { ChoiceMenu } from "@/client/features/charts/ChoiceMenu";
import { LoadError } from "@/client/features/settings/optic/layout";
import { formatRelativeTime } from "@/client/lib/relative-time";
import {
  DISCOVERY_FILTER_LABELS,
  DISCOVERY_FILTERS,
  DISCOVERY_RANGES,
  matchesFilter,
} from "@/types/schemas/hub-discovery";
import { BingState, CrawlCell, GoogleState, VisitsCell } from "./cells";
import type {
  DiscoveryPagesData,
  DiscoveryRow,
  DiscoveryView,
} from "./discoveryQueries";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): one row
// per page, every column headed by the source it comes from, and only the
// columns whose source is connected. Clicking a row opens its drawer.

const PAGE_SIZE = 50;
const nil = <span className="o-nil">–</span>;

type Sources = DiscoveryPagesData["sources"];

function columnsFor(sources: Sources): GridColumn<DiscoveryRow>[] {
  const columns: (GridColumn<DiscoveryRow> | false)[] = [
    {
      id: "path",
      header: "Page",
      width: "minmax(180px, 1fr)",
      sortable: true,
      cell: (row) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-(--o-ink)" title={row.url}>
            {row.path}
          </span>
          {row.inSitemap ? null : (
            <span className="text-xs text-(--o-ink-3)">Not in the sitemap</span>
          )}
        </span>
      ),
    },
    sources.inspection && {
      id: "google",
      header: "Google · Inspection",
      width: "minmax(130px, 200px)",
      help: "Google's index verdict from URL Inspection, or why the page should not rank.",
      cell: (row) => <GoogleState row={row} />,
    },
    sources.bing && {
      id: "bing",
      header: "Bing",
      width: "132px",
      hideBelow: 900,
      help: "Bing Webmaster Tools. Indexed: shown in Bing's results in 90 days. Crawled, no proof: fetched but never shown.",
      cell: (row) => <BingState row={row} />,
    },
    sources.crawlers && {
      id: "crawl",
      header: "Crawlers · Cloudflare",
      width: "136px",
      align: "end",
      sortable: true,
      hideBelow: 720,
      help: "Crawler requests in the range (UTC days), the AI crawlers' share, and 4xx/5xx answers.",
      cell: (row) => <CrawlCell row={row} />,
    },
    sources.search && {
      id: "clicks",
      header: "Search · GSC",
      width: "112px",
      align: "end",
      sortable: true,
      help: "Search Console clicks and impressions in the range (Pacific days).",
      cell: (row) =>
        row.search.impressions > 0 ? (
          <span
            className="o-tnum"
            title={`${fmtInt(row.search.impressions)} impressions`}
          >
            {fmtInt(row.search.clicks)}
            <span className="text-(--o-ink-3)">
              {" "}
              / {fmtInt(row.search.impressions)}
            </span>
          </span>
        ) : (
          nil
        ),
    },
    sources.ai && {
      id: "ai",
      header: "AI search · GSC",
      width: "104px",
      align: "end",
      sortable: true,
      hideBelow: 1000,
      help: "Impressions in Google's AI Overviews and AI Mode (Search Console's AI search figures).",
      cell: (row) => (row.aiImpressions ? fmtInt(row.aiImpressions) : nil),
    },
    sources.traffic && {
      id: "visits",
      header: "Visits · PostHog",
      width: "116px",
      align: "end",
      sortable: true,
      help: "Sessions that landed on the page, by channel: AI assistants, Google, Bing, direct, other.",
      cell: (row) => <VisitsCell row={row} />,
    },
    sources.traffic && {
      id: "signups",
      header: "Signups · PostHog",
      width: "112px",
      align: "end",
      sortable: true,
      hideBelow: 640,
      help: "Signups credited to the page: first page (the session landed here) · last page (the CTA was clicked here).",
      cell: (row) =>
        row.cta.signupsFirst + row.cta.signupsLast + row.cta.clicksLast > 0 ? (
          <span
            className="o-tnum"
            title={`CTA clicks here: ${fmtInt(row.cta.clicksLast)}; from sessions landing here: ${fmtInt(row.cta.clicksFirst)}`}
          >
            {fmtInt(row.cta.signupsFirst)}
            <span className="text-(--o-ink-3)">
              {" "}
              · {fmtInt(row.cta.signupsLast)}
            </span>
          </span>
        ) : (
          nil
        ),
    },
    sources.stores && {
      id: "store",
      header: "Store",
      width: "96px",
      align: "end",
      hideBelow: 1100,
      help: "App Store and Google Play listing views and downloads from campaigns named after the page.",
      cell: (row) =>
        row.store ? (
          <span
            className="o-tnum"
            title={`${fmtInt(row.store.pageViews)} listing views, ${fmtInt(row.store.downloads)} downloads`}
          >
            {fmtInt(row.store.downloads)}
            <span className="text-(--o-ink-3)">
              {" "}
              / {fmtInt(row.store.pageViews)}
            </span>
          </span>
        ) : (
          nil
        ),
    },
  ];
  return columns.filter((column) => column !== false);
}

const SORT_VALUE: Record<string, (row: DiscoveryRow) => number | string> = {
  path: (row) => row.path,
  crawl: (row) => row.crawl.total,
  clicks: (row) => row.search.clicks,
  ai: (row) => row.aiImpressions,
  visits: (row) => row.visits.total,
  signups: (row) => row.cta.signupsFirst + row.cta.signupsLast,
};

function Freshness({ data }: { data: DiscoveryPagesData }) {
  const stalest = data.freshness.stalest;
  if (!stalest) return null;
  return (
    <span
      className="text-xs text-(--o-ink-2)"
      title={data.freshness.sources
        .map(
          (source) =>
            `${source.label}: ${source.lastSuccessAt ? formatRelativeTime(source.lastSuccessAt) : "not synced yet"}`,
        )
        .join("\n")}
    >
      Oldest source: {stalest.label},{" "}
      {stalest.lastSuccessAt
        ? `synced ${formatRelativeTime(stalest.lastSuccessAt)}`
        : "not synced yet"}
      {stalest.dataThrough ? ` · data through ${stalest.dataThrough}` : ""}
    </span>
  );
}

export function PagesPanel({
  data,
  loadingSources,
  error,
  onRetry,
  retrying,
  view,
  onView,
}: {
  data: DiscoveryPagesData | undefined;
  /** The columns to draw while the first rows load. */
  loadingSources: Sources;
  error: unknown;
  onRetry: () => void;
  retrying: boolean;
  view: DiscoveryView;
  onView: (next: Partial<DiscoveryView>) => void;
}) {
  const [sortBy, setSortBy] = useState<GridSort>({
    field: "visits",
    dir: "desc",
  });
  const [page, setPage] = useState(1);
  const columns = columnsFor(data?.sources ?? loadingSources);
  const query = view.q.trim().toLowerCase();

  const shown = useMemo(() => {
    const rows = (data?.pages ?? []).filter(
      (row) =>
        matchesFilter(row, view.filter) &&
        (!query || row.path.toLowerCase().includes(query)),
    );
    const value = SORT_VALUE[sortBy.field] ?? SORT_VALUE.visits;
    if (!value) return rows;
    const dir = sortBy.dir === "asc" ? 1 : -1;
    return sort(rows, (a, b) => {
      const left = value(a);
      const right = value(b);
      const order =
        typeof left === "number" && typeof right === "number"
          ? left - right
          : String(left).localeCompare(String(right));
      return order * dir || a.path.localeCompare(b.path);
    });
  }, [data, view.filter, query, sortBy]);

  const pageCount = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const rows = shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const narrowed = view.filter !== "all" || query !== "";

  return (
    <Panel labelledBy="discovery-pages">
      <PanelHead
        id="discovery-pages"
        title="Pages"
        count={data ? fmtInt(shown.length) : undefined}
        actions={
          <Seg
            size="sm"
            label="Range"
            value={view.days}
            onChange={(days) => {
              setPage(1);
              onView({ days });
            }}
            options={DISCOVERY_RANGES.map((value) => ({
              value,
              label: `${value} days`,
            }))}
          />
        }
      />
      <div className="flex flex-wrap items-center gap-2 px-(--o-pad) pb-3">
        <ChoiceMenu
          label="Show"
          value={view.filter}
          narrowed={view.filter !== "all"}
          onChange={(filter) => {
            setPage(1);
            onView({ filter });
          }}
          options={DISCOVERY_FILTERS.map((filter) => ({
            value: filter,
            label: DISCOVERY_FILTER_LABELS[filter],
            hint: data ? fmtInt(data.counts[filter] ?? 0) : undefined,
          }))}
        />
        <label className="o-input flex w-56 max-w-full items-center gap-2">
          <MagnifyingGlassIcon
            aria-hidden
            className="shrink-0 text-(--o-ink-3)"
          />
          <input
            type="search"
            className="min-w-0 flex-1 bg-transparent outline-none"
            placeholder="Search by path"
            aria-label="Search pages by path"
            value={view.q}
            onChange={(event) => {
              setPage(1);
              onView({ q: event.target.value });
            }}
          />
        </label>
        <span className="o-grow" />
        {data ? <Freshness data={data} /> : null}
      </div>
      {error && !data ? (
        <LoadError
          error={error}
          fallback="Pages could not be loaded."
          onRetry={onRetry}
          retrying={retrying}
        />
      ) : !data ? (
        <DataGrid
          label="Pages"
          columns={columns}
          rows={[]}
          getRowId={(row) => row.path}
          loading={8}
        />
      ) : data.pages.length === 0 ? (
        <SectionMessage icon={FilesIcon} divider title="No pages yet">
          The sitemap connector lists the site's pages once a day, and visits
          add the pages people land on. Both fill this in as they sync.
        </SectionMessage>
      ) : shown.length === 0 ? (
        <SectionMessage
          compact
          divider
          title={
            query
              ? `No page matches "${view.q.trim()}"`
              : `No page is ${DISCOVERY_FILTER_LABELS[view.filter].toLowerCase()}`
          }
          actions={
            narrowed ? (
              <Btn size="sm" onClick={() => onView({ filter: "all", q: "" })}>
                Show all pages
              </Btn>
            ) : null
          }
        />
      ) : (
        <>
          <DataGrid
            label="Pages and who comes to them"
            columns={columns}
            rows={rows}
            getRowId={(row) => row.path}
            sort={sortBy}
            onSort={(field) =>
              setSortBy((prev) => ({
                field,
                dir:
                  prev.field === field && prev.dir === "desc" ? "asc" : "desc",
              }))
            }
            currentRowId={view.page}
            onRowOpen={(row) => onView({ page: row.path, change: null })}
          />
          <footer className="o-res-foot">
            <span className="o-tnum">
              {fmtInt(shown.length)} of {fmtInt(data.pages.length)} pages · last{" "}
              {view.days} days
            </span>
            <Pager page={current} pageCount={pageCount} onPage={setPage} />
          </footer>
        </>
      )}
    </Panel>
  );
}
