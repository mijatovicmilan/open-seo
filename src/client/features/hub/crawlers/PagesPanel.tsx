import { useEffect, useState } from "react";
import {
  DataGrid,
  FilterChip,
  fmtInt,
  Pager,
  Panel,
  PanelHead,
  SectionMessage,
  Seg,
  type GridColumn,
} from "@/client/components/optic";
import { LoadError } from "@/client/features/settings/optic/layout";
import {
  isAsset,
  type CrawlerPageRow,
  type CrawlerPages,
} from "./crawlerQueries";

// Seenly growth hub, Crawlers (fork feature, see FORK-CHANGES.md): the paths
// crawlers requested, what they got back (errors in red) and which bots
// read each one; one bot's paths when a bot is open.

type Filter = "pages" | "errors" | "all";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "pages", label: "Pages" },
  { value: "errors", label: "Errors" },
  { value: "all", label: "All paths" },
];

const PAGE_SIZE = 50;

function errorsOf(page: CrawlerPageRow) {
  return page.status["4xx"] + page.status["5xx"];
}

function keep(filter: Filter, page: CrawlerPageRow): boolean {
  if (filter === "errors") return errorsOf(page) > 0;
  if (filter === "pages") return !isAsset(page.path);
  return true;
}

function Count({ value, bad = false }: { value: number; bad?: boolean }) {
  if (value === 0) return <span className="o-nil">–</span>;
  return (
    <span
      className="o-tnum"
      style={bad ? { color: "var(--o-bad)" } : undefined}
    >
      {fmtInt(value)}
    </span>
  );
}

function columns(oneBot: boolean): GridColumn<CrawlerPageRow>[] {
  return [
    {
      id: "path",
      header: "Path",
      width: "minmax(120px, 1fr)",
      cell: (page) => (
        <span className="truncate font-mono text-xs" title={page.path}>
          {page.path}
        </span>
      ),
    },
    {
      id: "requests",
      header: "Requests",
      width: "96px",
      align: "end",
      cell: (page) => <span className="o-tnum">{fmtInt(page.requests)}</span>,
    },
    {
      id: "3xx",
      header: "3xx",
      help: "Redirected.",
      width: "64px",
      align: "end",
      hideBelow: 560,
      cell: (page) => <Count value={page.status["3xx"]} />,
    },
    {
      id: "4xx",
      header: "4xx",
      help: "Client errors: not found, forbidden, blocked.",
      width: "64px",
      align: "end",
      cell: (page) => <Count value={page.status["4xx"]} bad />,
    },
    {
      id: "5xx",
      header: "5xx",
      help: "Server errors.",
      width: "64px",
      align: "end",
      cell: (page) => <Count value={page.status["5xx"]} bad />,
    },
    ...(oneBot
      ? []
      : [
          {
            id: "bots",
            header: "Read by",
            width: "minmax(160px, 1.2fr)",
            hideBelow: 720,
            cell: (page: CrawlerPageRow) => {
              const names = page.bots.slice(0, 3).map((reader) => reader.bot);
              const more = page.bots.length - names.length;
              const all = page.bots
                .map((reader) => `${reader.bot} ${fmtInt(reader.requests)}`)
                .join(", ");
              return (
                <span className="truncate text-(--o-ink-2)" title={all}>
                  {names.join(", ")}
                  {more > 0 ? ` +${more}` : ""}
                </span>
              );
            },
          } satisfies GridColumn<CrawlerPageRow>,
        ]),
  ];
}

export function PagesPanel({
  data,
  loading,
  error,
  onRetry,
  retrying,
  bot,
  onClearBot,
}: {
  data: CrawlerPages | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  retrying: boolean;
  bot: string | null;
  onClearBot: () => void;
}) {
  const [filter, setFilter] = useState<Filter>("pages");
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [filter, bot, data]);
  const rows = (data?.pages ?? []).filter((entry) => keep(filter, entry));
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const shown = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const capped = data ? data.total > data.pages.length : false;

  return (
    <Panel labelledBy="crawler-pages">
      <PanelHead
        id="crawler-pages"
        title={bot ? "Paths this bot read" : "Paths crawlers read"}
        count={data ? fmtInt(rows.length) : undefined}
        actions={
          <Seg
            size="sm"
            label="Show"
            value={filter}
            onChange={setFilter}
            options={FILTERS}
          />
        }
      >
        {bot ? (
          <FilterChip
            name="Bot"
            value={bot}
            onEdit={onClearBot}
            onRemove={onClearBot}
            removeLabel="Show every bot's paths"
          />
        ) : null}
      </PanelHead>
      {error && !data ? (
        <LoadError
          error={error}
          fallback="Paths could not be loaded."
          onRetry={onRetry}
          retrying={retrying}
        />
      ) : data && rows.length === 0 ? (
        <SectionMessage title="Nothing to show" compact divider>
          {filter === "errors"
            ? "No crawler got a 4xx or 5xx answer in this range."
            : "No crawler requested a path like this in this range."}
        </SectionMessage>
      ) : (
        <>
          <DataGrid
            label={bot ? `Paths ${bot} read` : "Paths crawlers read"}
            columns={columns(Boolean(bot))}
            rows={shown}
            getRowId={(entry) => entry.path}
            loading={loading ? 8 : false}
          />
          {capped || pageCount > 1 ? (
            <footer className="o-res-foot">
              <span>
                {capped && data
                  ? `The ${fmtInt(data.pages.length)} most requested of ${fmtInt(data.total)} paths.`
                  : null}
              </span>
              <Pager page={page} pageCount={pageCount} onPage={setPage} />
            </footer>
          ) : null}
        </>
      )}
    </Panel>
  );
}
