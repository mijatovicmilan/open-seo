import { useState } from "react";
import { reverse } from "remeda";
import {
  DataGrid,
  fmtInt,
  Seg,
  type GridColumn,
} from "@/client/components/optic";
import { operatorLabel } from "@/shared/trafficSources";
import { KIND_LABEL } from "../crawlers/crawlerQueries";
import { RankList } from "../viz/RankList";
import { TrendChart } from "../viz/TrendChart";
import type { DiscoveryPageData } from "./discoveryQueries";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): the
// page drawer's activity: crawls per day by kind and the kinds or bots
// behind them, what AI did with the page (read, sent visits, showed it in
// Google's AI features) and the queries Google showed it for.

const nil = <span className="o-nil">–</span>;

const errorsOf = (errors: number) =>
  errors > 0 ? (
    <span className="text-(--o-bad)">{fmtInt(errors)} err</span>
  ) : null;

export function DrawerCrawls({ data }: { data: DiscoveryPageData }) {
  const [by, setBy] = useState<"kind" | "bot">("kind");
  if (!data.sources.crawlers) return null;
  const bots = data.row?.crawl.bots ?? [];
  const days = reverse(data.timeline);
  const total = data.crawlKinds.reduce((sum, kind) => sum + kind.requests, 0);
  return (
    <section className="o-disc-sec" aria-labelledby="disc-crawls">
      <div className="o-disc-sec-head">
        <h3 id="disc-crawls">
          Crawlers <span className="o-disc-sec-n o-tnum">{fmtInt(total)}</span>
        </h3>
        <Seg
          size="sm"
          label="Group by"
          value={by}
          onChange={setBy}
          options={[
            { value: "kind", label: "Kind" },
            { value: "bot", label: "Bot" },
          ]}
        />
      </div>
      <TrendChart
        stacked
        height={120}
        label="Crawls by day"
        points={days.map((day, index) => ({
          date: day.date,
          // Today's requests are still coming in.
          partial: index === days.length - 1,
          values: {
            ai: day.crawl.ai,
            search: day.crawl.search,
            other: day.crawl.other,
          },
        }))}
        series={[
          { key: "ai", label: "AI", color: "var(--o-chart-3)" },
          { key: "search", label: "Search engines", color: "var(--o-chart-1)" },
          { key: "other", label: "Other", color: "var(--o-chart-other)" },
        ]}
        empty="No crawler requests in the range"
      />
      {total > 0 ? (
        by === "kind" ? (
          <RankList
            labelHead="Kind"
            valueHead="Requests"
            title="Crawls by kind"
            limit={6}
            rows={data.crawlKinds.map((kind) => ({
              key: kind.kind,
              label: KIND_LABEL[kind.kind],
              value: kind.requests,
              sub:
                kind.kind === "probably_ai"
                  ? "not in AI"
                  : errorsOf(kind.errors),
            }))}
          />
        ) : (
          <RankList
            labelHead="Bot"
            valueHead="Requests"
            title="Crawls by bot"
            limit={6}
            rows={bots.map((bot) => ({
              key: bot.bot,
              label: bot.bot,
              value: bot.requests,
              sub: errorsOf(bot.bad),
            }))}
          />
        )
      ) : null}
    </section>
  );
}

export function DrawerAi({ data }: { data: DiscoveryPageData }) {
  const { row, sources } = data;
  if (!sources.crawlers && !sources.traffic && !sources.ai) return null;
  const stats = [
    sources.crawlers && { label: "AI bot reads", value: row?.crawl.ai ?? 0 },
    sources.traffic && { label: "Visits from AI", value: row?.visits.ai ?? 0 },
    sources.ai && { label: "AI Overviews", value: row?.aiImpressions ?? 0 },
  ].filter((stat) => stat !== false);
  return (
    <section className="o-disc-sec" aria-labelledby="disc-ai">
      <div className="o-disc-sec-head">
        <h3 id="disc-ai">AI</h3>
      </div>
      <div className="o-disc-stats">
        {stats.map((stat) => (
          <div key={stat.label}>
            <span>{stat.label}</span>
            <strong className="o-tnum">
              {stat.value ? fmtInt(stat.value) : nil}
            </strong>
          </div>
        ))}
      </div>
      {data.aiReferrals.length > 0 ? (
        <RankList
          labelHead="Assistant"
          valueHead="Visits"
          title="Visits from AI assistants"
          rows={data.aiReferrals.map((entry) => ({
            key: entry.source,
            label: operatorLabel(entry.source),
            value: entry.sessions,
          }))}
        />
      ) : null}
    </section>
  );
}

type Query = DiscoveryPageData["queries"][number];

const QUERY_COLUMNS: GridColumn<Query>[] = [
  {
    id: "query",
    header: "Query",
    width: "minmax(120px, 1fr)",
    cell: (query) => (
      <span className="truncate" title={query.query}>
        {query.query}
      </span>
    ),
  },
  {
    id: "clicks",
    header: "Clicks",
    width: "64px",
    align: "end",
    cell: (query) => (query.clicks ? fmtInt(query.clicks) : nil),
  },
  {
    id: "impressions",
    header: "Impr.",
    width: "64px",
    align: "end",
    cell: (query) => fmtInt(query.impressions),
  },
  {
    id: "position",
    header: "Pos.",
    width: "56px",
    align: "end",
    help: "Impression-weighted average position.",
    cell: (query) => query.position.toFixed(1),
  },
];

export function DrawerQueries({ data }: { data: DiscoveryPageData }) {
  if (!data.sources.search || data.queries.length === 0) return null;
  return (
    <section
      className="o-disc-sec o-disc-sec-flush"
      aria-labelledby="disc-queries"
    >
      <div className="o-disc-sec-head">
        <h3 id="disc-queries">Top queries</h3>
      </div>
      <DataGrid
        label="Top queries"
        columns={QUERY_COLUMNS}
        rows={data.queries}
        getRowId={(query) => query.query}
      />
    </section>
  );
}
