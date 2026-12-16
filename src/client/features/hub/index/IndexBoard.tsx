import { useState } from "react";
import type { HubSource } from "../hubQueries";
import { marksOf } from "../ServiceIcon";
import { fmtCount } from "../viz/format";
import { KpiBoard, type KpiTile } from "../viz/KpiBoard";
import type { TrendPoint } from "../viz/TrendChart";
import {
  shortDate,
  type BingAiOverview,
  type IndexOverview,
} from "./indexQueries";

// Seenly growth hub, Index (fork feature, see FORK-CHANGES.md): the Index
// screen's KPI board. Google's index from URL Inspection, Bing's proof,
// and the AI numbers from Search Console and Bing's uploads. The index
// tiles draw indexed against not indexed over time once a week of
// inspections is kept; until then the board opens on the first AI number
// with something to draw. Tiles that draw carry a chart mark; with nothing
// to draw, the chart shrinks to its message.

/** Days of inspections before the index tiles draw their history. */
const MIN_HISTORY_DAYS = 7;
const WINDOW = 28;
const CHART_HEIGHT = 260;
/** The chart's height when the selected tile has nothing to draw. */
const EMPTY_CHART_HEIGHT = 96;

function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

/** The tile's chart has something to draw. */
const draws = (tile: KpiTile) => (tile.trend?.points.length ?? 0) > 0;

type DayValue = { date: string; value: number; second?: number };

/** The last `WINDOW` days ending at the newest stored day, each with the
 *  same position `WINDOW` days before; missing days count 0. */
function windowed(rows: DayValue[]) {
  const end = rows.at(-1)?.date;
  if (!end) return null;
  const byDate = new Map(rows.map((row) => [row.date, row]));
  const start = addDays(end, -(WINDOW - 1));
  let current = 0;
  let previous = 0;
  let previousSeen = false;
  const points: TrendPoint[] = [];
  for (let index = 0; index < WINDOW; index += 1) {
    const date = addDays(start, index);
    const day = byDate.get(date);
    const back = byDate.get(addDays(date, -WINDOW));
    current += day?.value ?? 0;
    previous += back?.value ?? 0;
    if (back) previousSeen = true;
    points.push({
      date,
      values: { value: day?.value ?? 0, second: day?.second ?? 0 },
      previous: back ? back.value : null,
    });
  }
  // Only a period before that is stored in full is compared or drawn.
  const oldest = rows[0]?.date ?? end;
  const complete = previousSeen && oldest <= addDays(start, -WINDOW);
  return {
    points: complete
      ? points
      : points.map((point) => ({ ...point, previous: null })),
    current,
    previous: complete ? previous : null,
    end,
  };
}

export function IndexBoard({
  overview,
  sources,
  bingAi,
  projectId,
  inspectionConnected,
  bingConnected,
  aiConnected,
}: {
  overview: IndexOverview;
  /** The area's connected sources, for the tiles' marks. */
  sources: HubSource[];
  bingAi: BingAiOverview | undefined;
  projectId: string;
  inspectionConnected: boolean;
  bingConnected: boolean;
  aiConnected: boolean;
}) {
  const [selected, setSelected] = useState<string>();
  const { summary, history, inspection } = overview;
  const connect = `/p/${projectId}/settings/integrations#sources`;
  const indexTrend =
    history.length >= MIN_HISTORY_DAYS
      ? {
          stacked: true,
          series: [
            { key: "indexed", label: "Indexed", color: "var(--o-chart-good)" },
            {
              key: "notIndexed",
              label: "Not indexed",
              color: "var(--o-chart-bad)",
            },
          ],
          points: history.map((day) => ({
            date: day.date,
            values: { indexed: day.indexed, notIndexed: day.notIndexed },
          })),
        }
      : undefined;

  const ai = windowed(
    overview.ai.daily.map((day) => ({
      date: day.date,
      value: day.impressions,
      second: day.clicks,
    })),
  );
  const citations = windowed(
    (bingAi?.daily ?? []).map((day) => ({
      date: day.date,
      value: day.citations,
    })),
  );
  const notConnected = (label: string) => ({
    value: null,
    state: "notConnected" as const,
    cta: { label: `Connect ${label}`, href: connect },
  });

  const tiles: KpiTile[] = [
    {
      id: "indexed",
      source: marksOf(sources, "url_inspection"),
      label: "Indexed on Google",
      ...(inspectionConnected
        ? {
            value: summary.indexed,
            compareText: `of ${fmtCount(summary.inspected)} checked`,
            trend: indexTrend,
          }
        : notConnected("URL Inspection")),
      info: "Pages URL Inspection calls indexed, of every page it has checked.",
    },
    {
      id: "not-indexed",
      source: marksOf(sources, "url_inspection"),
      label: "Not indexed",
      ...(inspectionConnected
        ? {
            value: summary.notIndexed,
            compareText: "should rank",
            trend: indexTrend,
          }
        : notConnected("URL Inspection")),
      info: "Pages meant to rank that Google has not indexed. The reasons and their fixes are below.",
    },
    {
      id: "bing",
      source: marksOf(sources, "bing_index"),
      label: "Bing proven",
      ...(bingConnected
        ? {
            value: summary.bingIndexed,
            compareText: `${fmtCount(summary.bingCrawled)} crawled only`,
          }
        : notConnected("Bing")),
      info: "Pages Bing showed in results in the last 90 days. Crawled only: Bing fetched them but never showed them.",
    },
    {
      id: "ai",
      source: marksOf(sources, "gsc_ai"),
      label: "AI impressions",
      ...(!aiConnected
        ? notConnected("Search Console")
        : ai
          ? {
              value: ai.current,
              delta: {
                current: ai.current,
                previous: ai.previous,
                better: "up" as const,
              },
              compareText: ai.previous === null ? "last 28 days" : undefined,
              trend: {
                previousLabel: "Previous 28 days",
                series: [
                  {
                    key: "value",
                    label: "AI impressions",
                    color: "var(--o-chart-1)",
                  },
                  {
                    key: "second",
                    label: "AI clicks",
                    color: "var(--o-chart-3)",
                  },
                ],
                // A flat zero line says less than the empty message.
                points: ai.current > 0 ? ai.points : [],
                empty: "No AI search impressions in the last 28 days.",
              },
            }
          : {
              value: null,
              state: "noData" as const,
              reason: "First sync due",
            }),
      info: "Google's impressions in AI Overviews, AI Mode and Discover's AI features over the last 28 days of Search Console data.",
    },
    {
      id: "bing-ai",
      source: marksOf(sources, "bing_ai"),
      label: "Bing AI citations",
      ...(!bingAi
        ? { value: null, state: "loading" as const }
        : citations
          ? {
              value: citations.current,
              delta: {
                current: citations.current,
                previous: citations.previous,
                better: "up" as const,
              },
              compareText:
                citations.previous === null ? "last 28 days" : undefined,
              trend: {
                previousLabel: "Previous 28 days",
                series: [
                  {
                    key: "value",
                    label: "Citations",
                    color: "var(--o-chart-7)",
                  },
                ],
                points: citations.current > 0 ? citations.points : [],
                empty: "No Bing AI citations in the last 28 days.",
              },
            }
          : {
              value: null,
              state: "noData" as const,
              reason: "No daily export uploaded",
            }),
      info: "How often Copilot and Bing's AI answers cited the site, from the daily export uploaded below.",
    },
  ];

  // Open on the index history when there is one, else on the first AI
  // number that has something to draw.
  const charted = tiles.filter(
    (tile) => tile.trend && (tile.state ?? "ok") === "ok",
  );
  const opening = charted.find(draws)?.id ?? "ai";
  // The tile the board shows, as KpiBoard picks it.
  const current =
    charted.find((tile) => tile.id === (selected ?? opening)) ?? charted[0];
  return (
    <div className="o-hubc-board">
      <KpiBoard
        label="Index numbers"
        compareText="vs prior 28d"
        tiles={tiles}
        selected={selected ?? opening}
        onSelect={setSelected}
        chartHeight={
          current && draws(current) ? CHART_HEIGHT : EMPTY_CHART_HEIGHT
        }
      >
        {inspectionConnected ? (
          <p className="o-hubc-foot">
            {summary.notInspected > 0
              ? `${fmtCount(summary.notInspected)} pages still to check · `
              : ""}
            {fmtCount(inspection.usedLast24h)} checked in the last 24 hours (up
            to {fmtCount(inspection.dailyBudget)} a day)
            {inspection.nextDueAt && inspection.due === 0
              ? ` · next check ${shortDate(inspection.nextDueAt)}`
              : ""}
            {indexTrend
              ? ""
              : ` · the index history draws after ${MIN_HISTORY_DAYS} days of checks`}
          </p>
        ) : null}
      </KpiBoard>
    </div>
  );
}
