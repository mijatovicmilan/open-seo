import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { niceTicks } from "@/client/features/charts/TimeSeriesChart";
import { useChartWidth } from "@/client/features/charts/useChartWidth";
import { fmtCount, fmtDay } from "../viz/format";
import type { Row, TrendAnnotation, TrendSeries } from "../viz/TrendChart";
import { ChartTip, TrendLegend } from "../viz/TrendParts";

// Seenly growth hub, area F (Quality): new Sentry issues per day as bars
// stacked by level, the scope's releases as dashed markers. Daily counts
// are discrete, so bars, not the smoothed areas of the trend chart; the
// tooltip and legend are the trend chart's own.

export type IssueDay = {
  date: string;
  /** New issues per level key. */
  values: Record<string, number>;
  /** Today: still coming in. */
  partial: boolean;
};

const TICK = {
  fontSize: 12,
  fontFamily: "var(--o-font)",
  fill: "var(--o-ink-3)",
};

export function NewIssuesChart({
  days,
  series,
  releases,
  height,
  empty,
}: {
  days: IssueDay[];
  /** The levels that have issues, worst first. */
  series: TrendSeries[];
  releases: TrendAnnotation[];
  height: number;
  empty: string;
}) {
  const { containerRef, width } = useChartWidth();
  if (series.length === 0) {
    return (
      <div className="o-viz-chart o-viz-chart-empty" style={{ height }}>
        <p>{empty}</p>
      </div>
    );
  }
  // The shape the trend chart's tooltip reads.
  const rows: Row[] = days.map((day) => {
    const row: Row = {
      date: day.date,
      __partial: day.partial,
      __prev: null,
      __total: series.reduce((sum, s) => sum + (day.values[s.key] ?? 0), 0),
    };
    for (const s of series) {
      row[s.key] = day.values[s.key] ?? 0;
      row[`${s.key}__raw`] = day.values[s.key] ?? 0;
    }
    return row;
  });
  const ticks = niceTicks(
    Math.max(4, ...rows.map((row) => Number(row.__total))),
    true,
  );
  return (
    <div>
      <div
        ref={containerRef}
        className="o-viz-chart"
        style={{ height }}
        role="group"
        aria-label="New issues by day"
      >
        {width > 0 ? (
          <BarChart
            width={width}
            height={height}
            data={rows}
            margin={{ top: 8, right: 4, bottom: 0, left: 0 }}
            barCategoryGap="24%"
          >
            <CartesianGrid vertical={false} stroke="var(--o-chart-grid)" />
            <XAxis
              dataKey="date"
              tickFormatter={(date: string) => fmtDay(date)}
              tick={TICK}
              tickLine={false}
              axisLine={false}
              minTickGap={28}
              height={24}
              tickMargin={6}
              interval="preserveStartEnd"
            />
            <YAxis
              domain={[0, ticks.at(-1) ?? 4]}
              ticks={ticks}
              tickFormatter={(value: number) => fmtCount(value)}
              tick={TICK}
              tickLine={false}
              axisLine={false}
              width={32}
            />
            <Tooltip
              cursor={{ fill: "var(--o-hover)" }}
              isAnimationActive={false}
              content={({ active, label }) => {
                const row = rows.find((r) => r.date === label);
                if (!active || !row) return null;
                return (
                  <ChartTip
                    row={row}
                    series={series}
                    format={fmtCount}
                    percent={false}
                    better="down"
                    previousLabel=""
                    heading={fmtDay(String(label))}
                    notes={releases.filter((note) => note.date === label)}
                  />
                );
              }}
            />
            {releases.map((note) => (
              <ReferenceLine
                key={`${note.date}-${note.label}`}
                x={note.date}
                stroke="var(--o-ink-3)"
                strokeDasharray="2 3"
                ifOverflow="hidden"
              />
            ))}
            {series.map((s) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                stackId="levels"
                fill={s.color}
                maxBarSize={28}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        ) : null}
      </div>
      <TrendLegend series={series} previousLabel={null} partial={false} />
    </div>
  );
}
