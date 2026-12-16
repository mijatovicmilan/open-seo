import { useMemo, useState } from "react";
import { sort } from "remeda";
import { FilesIcon, MagnifyingGlassIcon } from "@phosphor-icons/react";
import {
  Btn,
  DataGrid,
  fmtInt,
  Pager,
  Panel,
  SectionMessage,
  type GridSort,
} from "@/client/components/optic";
import { LoadError } from "@/client/features/settings/optic/layout";
import {
  DISCOVERY_FILTER_LABELS,
  type DiscoveryViewFilter,
} from "@/types/schemas/hub-discovery";
import type { DiscoveryPagesData, DiscoveryView } from "./discoveryQueries";
import {
  columnsFor,
  crawlersSince,
  SORT_VALUE,
  type Sources,
} from "./pageColumns";
import { IssueChips, matchesView, PageSummary } from "./PageSummary";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): one row
// per page, its columns from the connected sources (`pageColumns.tsx`).
// The counts on top filter the table; clicking a row opens its drawer.

const PAGE_SIZE = 50;

const VIEW_LABELS: Record<DiscoveryViewFilter, string> = {
  ...DISCOVERY_FILTER_LABELS,
  indexed: "Indexed by Google",
  impressions: "Shown in Google",
  visited: "Visited",
};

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
  const sources = data?.sources ?? loadingSources;
  const columns = columnsFor({
    sources,
    crawlersFrom: crawlersSince(data),
    previous: data?.previous ?? null,
    days: view.days,
    rows: data?.pages ?? null,
  });
  const query = view.q.trim().toLowerCase();

  const shown = useMemo(() => {
    const rows = (data?.pages ?? []).filter(
      (row) =>
        matchesView(row, view.filter) &&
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
  const filtered = view.filter !== "all";
  // A search that finds pages the filter hides says so.
  const hiddenByFilter =
    data && query && filtered
      ? data.pages.filter((row) => row.path.toLowerCase().includes(query))
          .length
      : 0;
  const filterLabel = VIEW_LABELS[view.filter];
  const setFilter = (filter: DiscoveryViewFilter) => {
    setPage(1);
    onView({ filter });
  };

  return (
    <Panel labelledBy="discovery-pages" className="o-disc-pages">
      <h2 id="discovery-pages" className="o-sr">
        Pages
      </h2>
      <PageSummary
        data={data}
        sources={sources}
        filter={view.filter}
        onFilter={setFilter}
      />
      <div className="o-disc-bar">
        <label className="o-field o-disc-search">
          <MagnifyingGlassIcon aria-hidden />
          <input
            type="search"
            placeholder="Search pages"
            aria-label="Search pages by path"
            value={view.q}
            onChange={(event) => {
              setPage(1);
              onView({ q: event.target.value });
            }}
          />
        </label>
        <IssueChips data={data} filter={view.filter} onFilter={setFilter} />
        <span className="o-disc-bar-count o-tnum">
          {data
            ? filtered || query
              ? `${fmtInt(shown.length)} of ${fmtInt(data.pages.length)}`
              : `${fmtInt(data.pages.length)} pages`
            : null}
        </span>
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
          The sitemap lists the site's pages once a day, and visits add the
          pages people land on.
        </SectionMessage>
      ) : shown.length === 0 ? (
        hiddenByFilter > 0 ? (
          <SectionMessage
            compact
            divider
            title={`The filter hides ${fmtInt(hiddenByFilter)} ${hiddenByFilter === 1 ? "page" : "pages"} matching "${view.q.trim()}"`}
            actions={
              <Btn size="sm" onClick={() => setFilter("all")}>
                Clear the filter
              </Btn>
            }
          >
            Showing "{filterLabel}".
          </SectionMessage>
        ) : (
          <SectionMessage
            compact
            divider
            title={
              query
                ? `No page matches "${view.q.trim()}"`
                : `No page in "${filterLabel}"`
            }
            actions={
              <Btn
                size="sm"
                onClick={() => (query ? onView({ q: "" }) : setFilter("all"))}
              >
                {query ? "Clear the search" : "Show all pages"}
              </Btn>
            }
          />
        )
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
          {pageCount > 1 ? (
            <footer className="o-res-foot">
              <span className="o-tnum">
                {fmtInt(shown.length)} pages · last {view.days} days
              </span>
              <Pager page={current} pageCount={pageCount} onPage={setPage} />
            </footer>
          ) : null}
        </>
      )}
    </Panel>
  );
}
