import { useState } from "react";
import {
  cssVars,
  DataGrid,
  fmtInt,
  Panel,
  PanelHead,
  SectionMessage,
  Seg,
  type GridColumn,
} from "@/client/components/optic";
import type { CrawlerKind } from "@/types/schemas/hub-crawlers";
import {
  KIND_COLOR,
  KIND_LABEL,
  share,
  type CrawlerBotRow,
  type CrawlerOverview,
} from "./crawlerQueries";

// Seenly growth hub, Crawlers (fork feature, see FORK-CHANGES.md): every
// bot that crawled in the range, by operator and role. Opening a row shows
// the pages that bot read. Bots that only look like AI are flagged: no
// registry entry says who runs them.

type Filter = "all" | "ai" | "search_engine" | "other";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "ai", label: "AI" },
  { value: "search_engine", label: "Search" },
  { value: "other", label: "Other" },
];

function matches(filter: Filter, kind: CrawlerKind): boolean {
  if (filter === "all") return true;
  if (filter === "ai") {
    return kind !== "search_engine" && kind !== "other";
  }
  return kind === filter;
}

function errorsOf(bot: CrawlerBotRow) {
  return bot.status["4xx"] + bot.status["5xx"];
}

const COLUMNS: GridColumn<CrawlerBotRow>[] = [
  {
    id: "bot",
    header: "Bot",
    width: "minmax(160px, 1fr)",
    cell: (bot) => (
      <span className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate font-medium" title={bot.bot}>
            {bot.bot}
          </span>
          {bot.kind === "probably_ai" ? (
            <span
              className="o-tag text-xs"
              title="Its user agent or Cloudflare's category points to AI, but no list says who runs it."
              style={{ color: "var(--o-warn)" }}
            >
              Unconfirmed
            </span>
          ) : null}
        </span>
        <span className="truncate text-xs text-(--o-ink-3)">
          {bot.operatorLabel}
        </span>
      </span>
    ),
  },
  {
    id: "kind",
    header: "Role",
    width: "140px",
    hideBelow: 640,
    cell: (bot) => (
      <span className="o-tag">
        <span
          className="o-dot"
          style={cssVars({ "--c": KIND_COLOR[bot.kind] })}
        />
        {KIND_LABEL[bot.kind]}
      </span>
    ),
  },
  {
    id: "requests",
    header: "Requests",
    width: "96px",
    align: "end",
    cell: (bot) => <span className="o-tnum">{fmtInt(bot.requests)}</span>,
  },
  {
    id: "pages",
    header: "Paths",
    help: "Distinct paths it requested.",
    width: "80px",
    align: "end",
    hideBelow: 520,
    cell: (bot) => <span className="o-tnum">{fmtInt(bot.pages)}</span>,
  },
  {
    id: "errors",
    header: "4xx/5xx",
    help: "Requests answered with a client or server error.",
    width: "88px",
    align: "end",
    cell: (bot) => {
      const errors = errorsOf(bot);
      return errors > 0 ? (
        <span className="o-tnum" style={{ color: "var(--o-bad)" }}>
          {fmtInt(errors)}
        </span>
      ) : (
        <span className="o-nil">–</span>
      );
    },
  },
  {
    id: "verified",
    header: "Verified",
    help: "Share of its requests Cloudflare verified as coming from the bot it claims to be.",
    width: "88px",
    align: "end",
    hideBelow: 760,
    cell: (bot) => (
      <span className="o-tnum">{share(bot.verified, bot.requests)}</span>
    ),
  },
];

export function BotsPanel({
  data,
  loading,
  selected,
  onSelect,
}: {
  data: CrawlerOverview | undefined;
  loading: boolean;
  selected: string | null;
  onSelect: (bot: string | null) => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const rows = (data?.bots ?? []).filter((bot) => matches(filter, bot.kind));
  if (data && !data.hasData) return null;
  return (
    <Panel labelledBy="crawler-bots">
      <PanelHead
        id="crawler-bots"
        title="Bots"
        count={data ? fmtInt(rows.length) : undefined}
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
          label="Bots"
          columns={COLUMNS}
          rows={rows}
          getRowId={(bot) => bot.bot}
          loading={loading ? 6 : false}
          currentRowId={selected}
          onRowOpen={(bot) => onSelect(bot.bot === selected ? null : bot.bot)}
        />
      )}
      {data && data.monitors.requests > 0 ? (
        <footer className="o-res-foot">
          <span className="text-xs text-(--o-ink-2)">
            {`Left out: ${data.monitors.names.join(", ")}, ${data.monitors.names.length === 1 ? "an uptime monitor" : "uptime monitors"} (${fmtInt(data.monitors.requests)} requests). They check that the site is up, not its pages.`}
          </span>
        </footer>
      ) : null}
    </Panel>
  );
}
