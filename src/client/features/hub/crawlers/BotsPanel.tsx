import { useState } from "react";
import { SealCheckIcon } from "@phosphor-icons/react";
import {
  cssVars,
  DataGrid,
  GlassDialog,
  Panel,
  PanelHead,
  SectionMessage,
  Seg,
  type GridColumn,
} from "@/client/components/optic";
import { OTHER_OPERATOR_ID } from "@/shared/trafficSources";
import type { CrawlerKind } from "@/types/schemas/hub-crawlers";
import { fmtCount, fmtShare } from "../viz/format";
import { Sparkline } from "../viz/Sparkline";
import {
  daysAgo,
  KIND_COLOR,
  KIND_LABEL,
  type CrawlerBotRow,
  type CrawlerOverview,
} from "./crawlerQueries";

// Seenly growth hub, Crawlers (fork feature, see FORK-CHANGES.md): every
// bot that crawled in the range, by operator and kind, with its days as a
// sparkline. A click filters the whole screen to that bot (a second click
// clears it). Bots that only look like AI are flagged: no registry entry
// says who runs them. "Show all" opens the whole list in a dialog with a
// search, as "View all" does on the other lists.

type Filter = "all" | "ai" | "search_engine" | "other";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "ai", label: "AI" },
  { value: "search_engine", label: "Search" },
  { value: "other", label: "Other" },
];

function matches(filter: Filter, kind: CrawlerKind): boolean {
  if (filter === "all") return true;
  if (filter === "ai") return kind !== "search_engine" && kind !== "other";
  return kind === filter;
}

/** Bots listed before "Show all". */
const SHOWN = 12;

/** Most of its requests verified: the bot is who it says it is. */
const VERIFIED_MIN = 0.9;

function columns(today: string): GridColumn<CrawlerBotRow>[] {
  return [
    {
      id: "bot",
      header: "Bot",
      width: "minmax(150px, 1.4fr)",
      cell: (bot) => (
        <span className="flex min-w-0 flex-col">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-medium" title={bot.bot}>
              {bot.bot}
            </span>
            {bot.requests > 0 && bot.verified / bot.requests >= VERIFIED_MIN ? (
              <SealCheckIcon
                className="o-hubc-verified"
                weight="fill"
                aria-label="Verified by Cloudflare"
              />
            ) : null}
          </span>
          <span className="truncate text-xs text-(--o-ink-3)">
            {bot.operator === OTHER_OPERATOR_ID
              ? "Not identified"
              : bot.operatorLabel}
          </span>
        </span>
      ),
    },
    {
      id: "kind",
      header: "Kind",
      width: "152px",
      hideBelow: 640,
      cell: (bot) => (
        <span
          className="o-hubc-pill"
          style={cssVars({ "--c": KIND_COLOR[bot.kind] })}
          title={
            bot.kind === "probably_ai"
              ? "Its user agent or Cloudflare's category points to AI, but no list says who runs it."
              : undefined
          }
        >
          {KIND_LABEL[bot.kind]}
        </span>
      ),
    },
    {
      id: "requests",
      header: "Requests",
      width: "minmax(140px, 180px)",
      align: "end",
      cell: (bot) => (
        <span className="o-hubc-req">
          <Sparkline
            points={bot.daily}
            color={KIND_COLOR[bot.kind]}
            className="o-hubc-spark"
          />
          <span className="o-tnum">{fmtCount(bot.requests)}</span>
        </span>
      ),
    },
    {
      id: "verified",
      header: "Verified",
      help: "Share of its requests Cloudflare verified as coming from the bot it claims to be.",
      width: "80px",
      align: "end",
      hideBelow: 900,
      cell: (bot) => (
        <span className="o-tnum">{fmtShare(bot.verified, bot.requests)}</span>
      ),
    },
    {
      id: "pages",
      header: "Paths",
      help: "Distinct paths it requested.",
      width: "72px",
      align: "end",
      hideBelow: 520,
      cell: (bot) => <span className="o-tnum">{fmtCount(bot.pages)}</span>,
    },
    {
      id: "errors",
      header: "Errors",
      help: "Share of its requests answered 4xx or 5xx.",
      width: "72px",
      align: "end",
      cell: (bot) =>
        bot.errors > 0 ? (
          <span
            className="o-tnum"
            style={{ color: "var(--o-bad)" }}
            title={`${fmtCount(bot.errors)} requests`}
          >
            {fmtShare(bot.errors, bot.requests)}
          </span>
        ) : (
          <span className="o-nil">–</span>
        ),
    },
    {
      id: "seen",
      header: "Last seen",
      width: "104px",
      align: "end",
      hideBelow: 760,
      cell: (bot) => (
        <span className="text-(--o-ink-2)">{daysAgo(bot.lastSeen, today)}</span>
      ),
    },
  ];
}

export function BotsPanel({
  data,
  loading,
  selected,
  onSelect,
}: {
  data: CrawlerOverview | undefined;
  loading: boolean;
  selected: string | null;
  onSelect: (bot: string) => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rows = (data?.bots ?? []).filter((bot) => matches(filter, bot.kind));
  // The chosen bot stays in view even when it is past the first rows.
  const cut = rows.findIndex((bot) => bot.bot === selected) >= SHOWN;
  const shown = cut ? rows : rows.slice(0, SHOWN);
  const needle = query.trim().toLowerCase();
  const found = needle
    ? rows.filter((bot) =>
        `${bot.bot} ${bot.operatorLabel}`.toLowerCase().includes(needle),
      )
    : rows;
  const gridColumns = columns(data?.range.to ?? "");
  return (
    <Panel labelledBy="crawler-bots">
      <PanelHead
        id="crawler-bots"
        title="Bots"
        count={data ? fmtCount(rows.length) : undefined}
        actions={
          <Seg
            size="sm"
            label="Kind of bot"
            value={filter}
            onChange={setFilter}
            options={FILTERS}
          />
        }
      />
      {data && rows.length === 0 ? (
        <SectionMessage title="No bots of this kind" compact divider>
          None crawled in the last {data.range.days} days.
        </SectionMessage>
      ) : (
        <DataGrid
          label="Bots; open one to filter the page to it"
          columns={gridColumns}
          rows={shown}
          getRowId={(bot) => bot.bot}
          loading={loading ? 6 : false}
          currentRowId={selected}
          onRowOpen={(bot) => onSelect(bot.bot)}
        />
      )}
      {data && (rows.length > SHOWN || data.monitors.requests > 0) ? (
        <footer className="o-res-foot">
          <span className="text-xs text-(--o-ink-2)">
            {data.monitors.requests > 0
              ? `Left out: ${data.monitors.names.join(", ")} (uptime ${data.monitors.names.length === 1 ? "monitor" : "monitors"}, ${fmtCount(data.monitors.requests)} requests).`
              : null}
          </span>
          {rows.length > SHOWN && !cut ? (
            <button
              type="button"
              className="o-btn o-btn-quiet o-sm"
              onClick={() => setOpen(true)}
            >
              View all {fmtCount(rows.length)}
            </button>
          ) : null}
        </footer>
      ) : null}
      {open ? (
        <GlassDialog
          title="Bots"
          onClose={() => {
            setOpen(false);
            setQuery("");
          }}
          closeButton
          size="wide"
        >
          <div className="o-viz-all">
            <input
              className="o-input"
              type="search"
              placeholder="Search bots"
              aria-label="Search bots by name or operator"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              autoFocus
            />
            <div className="o-viz-all-list o-hubc-all-bots">
              {found.length > 0 ? (
                <DataGrid
                  label="Every bot; open one to filter the page to it"
                  columns={gridColumns}
                  rows={found}
                  getRowId={(bot) => bot.bot}
                  currentRowId={selected}
                  onRowOpen={(bot) => {
                    onSelect(bot.bot);
                    setOpen(false);
                    setQuery("");
                  }}
                />
              ) : (
                <p className="o-viz-rank-empty">
                  No bot matches “{query.trim()}”.
                </p>
              )}
            </div>
          </div>
        </GlassDialog>
      ) : null}
    </Panel>
  );
}
