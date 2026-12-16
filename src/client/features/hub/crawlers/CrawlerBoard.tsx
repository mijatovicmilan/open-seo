import { ArrowDownIcon, ArrowUpIcon } from "@phosphor-icons/react";
import { cn } from "cn";
import { InfoTip } from "@/client/features/dashboard/parts";
import {
  UNCONFIRMED_AI_NOTE,
  type CrawlerGrouping,
  type CrawlerKind,
} from "@/types/schemas/hub-crawlers";
import { fmtCount, fmtDay, fmtPercent, fmtShare } from "../viz/format";
import { KpiBoard, type KpiTile } from "../viz/KpiBoard";
import type { TrendPoint, TrendSeries } from "../viz/TrendChart";
import {
  KIND_COLOR,
  RANK_COLORS,
  type CrawlerOverview,
} from "./crawlerQueries";

// Seenly growth hub, Crawlers (fork feature, see FORK-CHANGES.md): the
// Crawlers screen's KPI board. Six tiles (requests, AI, search engines,
// pages crawled, error rate, verified share); the requests tiles draw
// stacked areas split the way the screen's "Group by" says, the others a
// line, each with the period before in grey and today dashed.

export type CrawlerTileId =
  | "requests"
  | "ai"
  | "search"
  | "pages"
  | "errors"
  | "verified";

/** Tiles whose chart is split by the "Group by" control. */
export const GROUPED_TILES: readonly CrawlerTileId[] = [
  "requests",
  "ai",
  "search",
];

type Day = CrawlerOverview["daily"][number];
type Totals = CrawlerOverview["totals"];

function seriesColor(grouping: CrawlerGrouping, key: string, index: number) {
  if (key === "__other") return "var(--o-chart-other)";
  if (grouping === "kind") return KIND_COLOR[key as CrawlerKind];
  return RANK_COLORS[index] ?? "var(--o-chart-other)";
}

const rate = (part: number, whole: number) => (whole > 0 ? part / whole : null);

/** A rate's change in percentage points, coloured by which way is good.
 *  The shared Delta words changes as whole percents, which misreads
 *  rates of a few percent. */
function PointsChange({
  current,
  previous,
  better,
  compareText,
}: {
  current: number | null;
  previous: number | null;
  better: "up" | "down";
  compareText: string;
}) {
  const diff =
    current !== null && previous !== null ? (current - previous) * 100 : null;
  const shown = diff === null ? null : Math.round(Math.abs(diff) * 10) / 10;
  const good = diff !== null && (better === "up" ? diff > 0 : diff < 0);
  return (
    <span className="o-hubc-change">
      {diff !== null && shown !== null ? (
        <span
          className={cn(
            "o-viz-delta",
            shown === 0 ? "o-flat" : good ? "o-up" : "o-down",
          )}
          title={`${shown === 0 ? "Same as" : `${diff > 0 ? "Up" : "Down"} ${shown} points from`} ${fmtPercent(previous)} the range before.`}
        >
          {shown === 0 ? null : diff > 0 ? (
            <ArrowUpIcon aria-hidden weight="bold" />
          ) : (
            <ArrowDownIcon aria-hidden weight="bold" />
          )}
          {shown === 0 ? "Same" : `${shown} pts`}
        </span>
      ) : null}
      <span>{compareText}</span>
    </span>
  );
}

export function CrawlerBoard({
  data,
  grouping,
  selected,
  onSelect,
}: {
  data: CrawlerOverview | undefined;
  grouping: CrawlerGrouping;
  selected: CrawlerTileId;
  onSelect: (id: CrawlerTileId) => void;
}) {
  const ids: CrawlerTileId[] = [
    "requests",
    "ai",
    "search",
    "pages",
    "errors",
    "verified",
  ];
  const compareText = !data
    ? "vs previous period"
    : data.previous.covered
      ? `vs previous ${data.range.days} days`
      : "";
  if (!data) {
    return (
      <div className="o-hubc-board">
        <KpiBoard
          label="Crawler numbers"
          compareText={compareText}
          tiles={ids.map((id) => ({
            id,
            label: id,
            value: null,
            state: "loading",
          }))}
        />
      </div>
    );
  }

  const today = data.range.to;
  const prev = data.previous.totals;
  const before = data.previous.daily;
  const label = `Previous ${data.range.days} days`;

  /** A count tile's points: one value per series, and the period before. */
  const countPoints = (
    keyOf: (day: Day) => Record<string, number | null>,
    previousOf: (totals: Totals) => number,
  ): TrendPoint[] =>
    data.daily.map((day, index) => ({
      date: day.date,
      values: keyOf(day),
      previous: before?.[index] ? previousOf(before[index]) : null,
      partial: day.date === today,
    }));

  const grouped = (
    subset: "all" | "ai" | "search",
    total: (totals: Totals) => number,
  ) => {
    const meta = data.series[subset][grouping];
    const series: TrendSeries[] = meta.map((entry, index) => ({
      key: entry.key,
      label: entry.label,
      color: seriesColor(grouping, entry.key, index),
    }));
    return {
      stacked: true,
      series,
      previousLabel: label,
      points: countPoints(
        (day) =>
          Object.fromEntries(
            meta.map((entry) => [
              entry.key,
              day.split[subset][grouping][entry.key] ?? 0,
            ]),
          ),
        total,
      ),
      empty: "No requests of this kind in the range.",
    };
  };

  const rateTrend = (
    key: "errors" | "verified",
    name: string,
    color: string,
    better: "up" | "down",
  ) => ({
    kind: "line" as const,
    better,
    format: fmtPercent,
    previousLabel: label,
    series: [{ key, label: name, color }],
    points: data.daily.map((day, index) => {
      const back = before?.[index];
      return {
        date: day.date,
        values: { [key]: rate(day[key], day.requests) },
        previous: back ? rate(back[key], back.requests) : null,
        partial: day.date === today,
      };
    }),
  });

  const { totals } = data;
  const delta = (pick: (t: Totals) => number, better: "up" | "none") => ({
    current: pick(totals),
    previous: prev ? pick(prev) : null,
    better,
  });
  const rateTile = (key: "errors" | "verified", better: "up" | "down") => (
    <PointsChange
      current={rate(totals[key], totals.requests)}
      previous={prev ? rate(prev[key], prev.requests) : null}
      better={better}
      compareText={compareText}
    />
  );

  const tiles: KpiTile[] = [
    {
      id: "requests",
      label: "Requests",
      value: totals.requests,
      delta: delta((t) => t.requests, "none"),
      info: "Requests from search engines, AI and other bots, as Cloudflare samples them (estimates). Uptime monitors are left out.",
      trend: grouped("all", (t) => t.requests),
    },
    {
      id: "ai",
      label: "AI crawlers",
      value: totals.ai,
      delta: delta((t) => t.ai, "up"),
      footer:
        totals.probablyAi > 0 ? (
          <span
            title={`${fmtShare(totals.ai, totals.requests)} of requests. Not in this total: ${fmtCount(totals.probablyAi)} requests from unconfirmed AI bots.`}
          >
            {fmtShare(totals.ai, totals.requests)} ·{" "}
            {fmtCount(totals.probablyAi)} unconfirmed
          </span>
        ) : (
          `${fmtShare(totals.ai, totals.requests)} of requests`
        ),
      info: `AI training, AI search and AI user fetches: the AI reads the overview counts. Unconfirmed AI is kept outside this total: ${UNCONFIRMED_AI_NOTE}`,
      color: KIND_COLOR.ai_search,
      trend: grouped("ai", (t) => t.ai),
    },
    {
      id: "search",
      label: "Search engines",
      value: totals.search,
      delta: delta((t) => t.search, "up"),
      footer: `${fmtShare(totals.search, totals.requests)} of requests`,
      info: "Googlebot, Bingbot and the other search engines' crawlers.",
      trend: grouped("search", (t) => t.search),
    },
    {
      id: "pages",
      label: "Pages crawled",
      value: totals.pages,
      delta: delta((t) => t.pages, "up"),
      footer:
        data.sitemap.pages > 0
          ? `${fmtCount(data.sitemap.crawled)} of ${fmtCount(data.sitemap.pages)} sitemap pages`
          : undefined,
      info: "Distinct pages crawlers requested; stylesheets, scripts, images and fonts are not counted.",
      trend: {
        previousLabel: label,
        series: [
          { key: "pages", label: "Pages crawled", color: "var(--o-chart-1)" },
        ],
        points: countPoints(
          (day) => ({ pages: day.pages }),
          (t) => t.pages,
        ),
      },
    },
    {
      id: "errors",
      label: "Error rate",
      value: rate(totals.errors, totals.requests),
      format: fmtPercent,
      compareText: "",
      footer: rateTile("errors", "down"),
      info: `Share of requests answered 4xx or 5xx: ${fmtCount(totals.errors)} in the range.`,
      trend: rateTrend("errors", "Error rate", "var(--o-chart-bad)", "down"),
    },
    {
      id: "verified",
      label: "Verified",
      value: rate(totals.verified, totals.requests),
      format: fmtPercent,
      compareText: "",
      footer: rateTile("verified", "up"),
      info: "Share of requests Cloudflare verified as coming from the bot they claim to be. Unverified requests may be scrapers posing as a known bot.",
      trend: rateTrend(
        "verified",
        "Verified share",
        "var(--o-chart-good)",
        "up",
      ),
    },
  ];

  const dataFrom = data.coverage.dataFrom;
  const short = dataFrom !== null && dataFrom > data.range.from;
  return (
    <div className="o-hubc-board">
      <KpiBoard
        label="Crawler numbers"
        compareText={compareText}
        tiles={tiles}
        selected={selected}
        onSelect={(id) => onSelect(id as CrawlerTileId)}
      >
        {short ? (
          <p className="o-hubc-foot">
            {data.coverage.loading
              ? `Data from ${fmtDay(dataFrom)}; older days are still loading.`
              : `Cloudflare has crawler data from ${fmtDay(dataFrom)} on.`}
          </p>
        ) : !data.previous.covered ? (
          <p className="o-hubc-foot">
            No changes: the {data.range.days} days before are not stored
            (Cloudflare keeps 31 days). The 7-day range compares.
          </p>
        ) : null}
        {data.totals.probablyAi > 0 ? (
          <p className="o-hubc-foot">
            {fmtCount(data.totals.probablyAi)} unconfirmed AI requests are
            outside the AI crawlers total.{" "}
            <InfoTip label="About unconfirmed AI">
              {UNCONFIRMED_AI_NOTE}
            </InfoTip>
          </p>
        ) : null}
      </KpiBoard>
    </div>
  );
}
