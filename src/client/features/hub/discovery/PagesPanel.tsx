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
import type { DiscoveryPagesData, DiscoveryView } from "./discoveryQueries";
import {
  columnsFor,
  crawlersSince,
  SORT_VALUE,
  type Sources,
} from "./pageColumns";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): one row
// per page, every column headed by the source it comes from, and only the
// columns whose source is connected (`pageColumns.tsx`). Clicking a row
// opens its drawer.

const PAGE_SIZE = 50;

// One line with a fixed basis, so the text wraps (or not) exactly as its
// ghost did and the table under it stays put.
const FRESHNESS =
  "h-5 min-w-0 grow basis-72 truncate text-xs leading-5 text-(--o-ink-2) sm:text-right";

function Freshness({ data }: { data: DiscoveryPagesData }) {
  const { stalest, sources } = data.freshness;
  const failing = sources.filter((source) => source.failing);
  if (!stalest && failing.length === 0) return <span className={FRESHNESS} />;
  return (
    <span
      className={FRESHNESS}
      title={sources
        .map((source) =>
          [
            `${source.label}: ${source.lastSuccessAt ? `synced ${formatRelativeTime(source.lastSuccessAt)}` : "not synced yet"}`,
            source.failing ? "last run failed" : null,
          ]
            .filter(Boolean)
            .join(", "),
        )
        .join("\n")}
    >
      {stalest?.lastSuccessAt
        ? `Oldest source: ${stalest.label}, synced ${formatRelativeTime(stalest.lastSuccessAt)}${stalest.dataThrough ? ` · data through ${stalest.dataThrough}` : ""}`
        : null}
      {stalest && failing.length > 0 ? " · " : null}
      {failing.length > 0
        ? `${failing.map((source) => source.label).join(", ")}: last run failed`
        : null}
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
  const columns = columnsFor(
    data?.sources ?? loadingSources,
    crawlersSince(data),
  );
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
  const filtered = view.filter !== "all";
  // A search that finds pages the filter hides says so.
  const hiddenByFilter =
    data && query && filtered
      ? data.pages.filter((row) => row.path.toLowerCase().includes(query))
          .length
      : 0;
  const filterLabel = DISCOVERY_FILTER_LABELS[view.filter];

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
        <label className="o-field w-56 max-w-full">
          <MagnifyingGlassIcon aria-hidden />
          <input
            type="search"
            placeholder="Search by path"
            aria-label="Search pages by path"
            value={view.q}
            onChange={(event) => {
              setPage(1);
              onView({ q: event.target.value });
            }}
          />
        </label>
        {data ? (
          <Freshness data={data} />
        ) : (
          <span
            className={`${FRESHNESS} flex items-center sm:justify-end`}
            aria-hidden
          >
            <span className="o-ghost w-72 max-w-full" />
          </span>
        )}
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
        hiddenByFilter > 0 ? (
          <SectionMessage
            compact
            divider
            title={`The filter hides ${fmtInt(hiddenByFilter)} ${hiddenByFilter === 1 ? "page" : "pages"} matching "${view.q.trim()}"`}
            actions={
              <Btn size="sm" onClick={() => onView({ filter: "all" })}>
                Clear the filter
              </Btn>
            }
          >
            Show is set to "{filterLabel}".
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
                onClick={() => onView(query ? { q: "" } : { filter: "all" })}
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
