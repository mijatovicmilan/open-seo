// Seenly growth hub, charts (fork feature, see FORK-CHANGES.md): the one
// time-series chart of the hub screens. Areas with a soft gradient (or
// lines), one series or several stacked, optionally as shares of 100%;
// the previous period as a grey line; the unfinished last days dashed;
// releases and notes as vertical markers. Horizontal gridlines only, no
// axis lines, tabular numbers, one shared tooltip with current, previous
// and change.
import { type ReactNode, useId, useMemo } from "react";
import { reverse } from "remeda";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { niceTicks } from "@/client/features/charts/TimeSeriesChart";
import { useChartWidth } from "@/client/features/charts/useChartWidth";
import { fmtCount, fmtDay } from "./format";
import { ChartTip, TrendLegend } from "./TrendParts";

export type TrendSeries = {
  key: string;
  label: string;
  /** A series token, "var(--o-chart-1)"; the same entity keeps its colour
   *  on every screen. */
  color: string;
};

export type TrendPoint = {
  /** YYYY-MM-DD (or any bucket key; then pass `tick` and `label`). */
  date: string;
  /** Value per series key; null where nothing was measured. */
  values: Record<string, number | null>;
  /** The previous period's total for the same position, when compared. */
  previous?: number | null;
  /** Still being reported (today, Search Console's last days): dashed. */
  partial?: boolean;
  /** Axis text; defaults to "Dec 14". */
  tick?: string;
  /** Tooltip heading; defaults to "Dec 14". */
  label?: string;
};

export type TrendAnnotation = { date: string; label: string };

export type TrendChartProps = {
  points: TrendPoint[];
  series: TrendSeries[];
  /** "area" (default) or "line". */
  kind?: "area" | "line";
  /** Stack the series (channels, bot kinds). */
  stacked?: boolean;
  /** Stack as shares of 100% per day; the previous line is not drawn. */
  percent?: boolean;
  /** Formats values on the axis and in the tooltip (default fmtCount). */
  format?: (value: number) => string;
  /** Which way is good, for the tooltip's change colour. */
  better?: "up" | "down" | "none";
  /** The previous line's name in the tooltip ("Previous 28 days"). */
  previousLabel?: string;
  annotations?: TrendAnnotation[];
  /** Pixels; 260 by default. */
  height?: number;
  /** Ghost gridlines in the chart's place while data loads. */
  loading?: boolean;
  /** Shown in the chart's place when no point has a value. */
  empty?: ReactNode;
  /** Accessible name of the chart. */
  label?: string;
};

export type Row = Record<string, number | string | boolean | null>;

const TICK = {
  fontSize: 12,
  fontFamily: "var(--o-font)",
  fill: "var(--o-ink-3)",
};

const positive = (point: TrendPoint | undefined, key: string) =>
  (point?.values[key] ?? 0) > 0;

/** Values per series as drawn: shares in percent mode, split into the
 *  solid part and the dashed part that carries on from the last complete
 *  point, so the line has no gap. Stacked, each series also gets its
 *  band's top edge (`__edge_solid`, `__edge_dash`), drawn only where the
 *  band has height on that day or next to it: a band of 0 would otherwise
 *  lay its colour over the edge of the band below, and the top series
 *  would outline the total. */
function toRows(
  points: TrendPoint[],
  series: TrendSeries[],
  percent: boolean,
  stacked: boolean,
): Row[] {
  return points.map((point, index) => {
    const total = series.reduce(
      (sum, s) => sum + (point.values[s.key] ?? 0),
      0,
    );
    const before = points[index - 1];
    const next = points[index + 1];
    const dashed = Boolean(point.partial) || Boolean(next?.partial);
    const row: Row = {
      date: point.date,
      __partial: Boolean(point.partial),
      __total: total,
      __prev: percent ? null : (point.previous ?? null),
    };
    let top = 0;
    for (const s of series) {
      const raw = point.values[s.key] ?? null;
      const value =
        raw !== null && percent ? (total > 0 ? (raw / total) * 100 : 0) : raw;
      row[`${s.key}__raw`] = raw;
      row[`${s.key}__solid`] = point.partial ? null : value;
      row[`${s.key}__dash`] = dashed ? value : null;
      if (!stacked) continue;
      top += value ?? 0;
      const edge =
        value !== null &&
        (positive(point, s.key) ||
          positive(before, s.key) ||
          positive(next, s.key))
          ? top
          : null;
      row[`${s.key}__edge_solid`] = point.partial ? null : edge;
      row[`${s.key}__edge_dash`] = dashed ? edge : null;
    }
    return row;
  });
}

function yScale(
  rows: Row[],
  series: TrendSeries[],
  stacked: boolean,
  percent: boolean,
) {
  if (percent)
    return {
      domain: [0, 100] as [number, number],
      ticks: [0, 25, 50, 75, 100],
    };
  let max = 0;
  for (const row of rows) {
    const values = series.map((s) => Number(row[`${s.key}__raw`] ?? 0));
    const top = stacked
      ? values.reduce((a, b) => a + b, 0)
      : Math.max(0, ...values);
    max = Math.max(max, top, Number(row.__prev ?? 0));
  }
  // Whole-number ticks for counts; any fraction makes it a rate.
  const integer = rows.every((row) =>
    [row.__prev, ...series.map((s) => row[`${s.key}__raw`])].every(
      (value) => value === null || Number.isInteger(Number(value)),
    ),
  );
  const ticks = niceTicks(Math.max(max, integer ? 4 : 0), integer);
  return { domain: [0, ticks.at(-1) ?? 1] as [number, number], ticks };
}

/** The chart; see TrendChartProps. Draws its own legend for two or more
 *  series, and names the previous and dashed parts when present. */
// Series keys are labels ("AI Assistant"); an SVG id can't hold spaces.
function svgId(key: string): string {
  return key.replace(/[^\w-]/g, "_");
}

/** Stacked: a band's own top edge, drawn over all the fills. */
function edgeLine(s: TrendSeries, part: "solid" | "dash") {
  return (
    <Line
      key={`${s.key}-${part}-edge`}
      dataKey={`${s.key}__edge_${part}`}
      type="monotone"
      stroke={s.color}
      strokeWidth={2}
      strokeOpacity={part === "dash" ? 0.7 : 1}
      strokeDasharray={part === "dash" ? "4 4" : undefined}
      dot={false}
      activeDot={
        part === "dash"
          ? false
          : { r: 4, strokeWidth: 2, stroke: "var(--o-slab-solid)" }
      }
      connectNulls={false}
      isAnimationActive={false}
    />
  );
}

export function TrendChart({
  points,
  series,
  kind = "area",
  stacked = false,
  percent = false,
  format = fmtCount,
  better = "up",
  previousLabel = "Previous period",
  annotations = [],
  height = 260,
  loading = false,
  empty = "No data for this period yet.",
  label = "Trend chart",
}: TrendChartProps) {
  const { containerRef, width } = useChartWidth();
  const gradientId = useId().replace(/:/g, "");
  const isStacked = stacked || percent;
  const area = kind === "area";
  const edges = area && isStacked;
  const rows = useMemo(
    () => toRows(points, series, percent, edges),
    [points, series, percent, edges],
  );
  const scale = useMemo(
    () => yScale(rows, series, isStacked, percent),
    [rows, series, isStacked, percent],
  );
  const hasData = points.some((p) =>
    series.some(
      (s) => p.values[s.key] !== null && p.values[s.key] !== undefined,
    ),
  );
  const hasPrev = !percent && points.some((p) => p.previous != null);
  const hasPartial = points.some((p) => p.partial);
  const pointByDate = new Map(points.map((p) => [p.date, p]));
  const tickOf = (date: string) => pointByDate.get(date)?.tick ?? fmtDay(date);
  const axisLabel = (value: number) => (percent ? `${value}%` : format(value));
  const yWidth =
    Math.max(...scale.ticks.map((tick) => axisLabel(tick).length)) * 7 + 10;

  if (loading || !hasData) {
    return (
      <div
        className={
          loading
            ? "o-viz-chart o-viz-chart-ghost"
            : "o-viz-chart o-viz-chart-empty"
        }
        style={{ height }}
        aria-busy={loading || undefined}
      >
        {loading ? null : <p>{empty}</p>}
      </div>
    );
  }

  const shape = (s: TrendSeries, part: "solid" | "dash") => {
    const dash = part === "dash";
    const key = `${s.key}-${part}`;
    const common = {
      dataKey: `${s.key}__${part}`,
      type: "monotone" as const,
      stroke: s.color,
      strokeWidth: 2,
      strokeOpacity: dash ? 0.7 : 1,
      strokeDasharray: dash ? "4 4" : undefined,
      dot: false,
      activeDot: dash
        ? false
        : { r: 4, strokeWidth: 2, stroke: "var(--o-slab-solid)" },
      connectNulls: false,
      isAnimationActive: false,
    };
    if (!area) return <Line key={key} {...common} />;
    return (
      <Area
        key={key}
        {...common}
        {...(edges ? { stroke: "none", activeDot: false } : {})}
        stackId={isStacked ? part : undefined}
        fill={`url(#${gradientId}-${svgId(s.key)})`}
        fillOpacity={dash ? 0.5 : 1}
      />
    );
  };

  return (
    <div>
      <div
        ref={containerRef}
        className="o-viz-chart"
        style={{ height }}
        role="group"
        aria-label={label}
      >
        {width > 0 ? (
          <ComposedChart
            width={width}
            height={height}
            data={rows}
            margin={{ top: 8, right: 4, bottom: 0, left: 0 }}
          >
            <defs>
              {series.map((s) => (
                <linearGradient
                  key={s.key}
                  id={`${gradientId}-${svgId(s.key)}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop
                    offset="0%"
                    stopColor={s.color}
                    stopOpacity={isStacked ? 0.45 : 0.3}
                  />
                  <stop
                    offset="100%"
                    stopColor={s.color}
                    stopOpacity={isStacked ? 0.18 : 0}
                  />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid vertical={false} stroke="var(--o-chart-grid)" />
            <XAxis
              dataKey="date"
              tickFormatter={tickOf}
              tick={TICK}
              tickLine={false}
              axisLine={false}
              minTickGap={28}
              height={24}
              tickMargin={6}
              interval="preserveStartEnd"
            />
            <YAxis
              domain={scale.domain}
              ticks={scale.ticks}
              tickFormatter={axisLabel}
              tick={TICK}
              tickLine={false}
              axisLine={false}
              width={yWidth}
            />
            <Tooltip
              cursor={{ stroke: "var(--o-chart-cursor)", strokeWidth: 1 }}
              isAnimationActive={false}
              content={({ active, label: date }) => {
                const row = rows.find((r) => r.date === date);
                if (!active || !row) return null;
                const point = pointByDate.get(String(date));
                return (
                  <ChartTip
                    row={row}
                    series={series}
                    format={format}
                    percent={percent}
                    better={better}
                    previousLabel={previousLabel}
                    heading={point?.label ?? fmtDay(String(date))}
                    notes={annotations.filter((note) => note.date === date)}
                  />
                );
              }}
            />
            {annotations.map((note) => (
              <ReferenceLine
                key={`${note.date}-${note.label}`}
                x={note.date}
                stroke="var(--o-ink-3)"
                strokeDasharray="2 3"
                ifOverflow="hidden"
              />
            ))}
            {hasPrev ? (
              <Line
                dataKey="__prev"
                type="monotone"
                stroke="var(--o-chart-prev)"
                strokeWidth={1.5}
                dot={false}
                activeDot={false}
                isAnimationActive={false}
              />
            ) : null}
            {series.map((s) => shape(s, "solid"))}
            {hasPartial ? series.map((s) => shape(s, "dash")) : null}
            {/* Top band first: where a thin band's edge meets the one
                below, the bigger band's colour stays on top. */}
            {edges ? reverse(series).map((s) => edgeLine(s, "solid")) : null}
            {edges && hasPartial
              ? reverse(series).map((s) => edgeLine(s, "dash"))
              : null}
          </ComposedChart>
        ) : null}
      </div>
      <TrendLegend
        series={series}
        previousLabel={hasPrev ? previousLabel : null}
        partial={hasPartial}
      />
    </div>
  );
}
