// Seenly growth hub, charts (fork feature, see FORK-CHANGES.md): the trend
// chart's y scale, stacked edges, tooltip card and legend.
import { Line } from "recharts";
import { cssVars } from "@/client/components/optic";
import { niceTicks } from "@/client/features/charts/TimeSeriesChart";
import { Delta } from "./Delta";
import { fmtPercent } from "./format";
import type { Row, TrendAnnotation, TrendSeries } from "./TrendChart";

/** The shared tooltip: every series' value (and share in percent mode),
 *  then the total against the previous period with its change, then the
 *  day's notes. */
export function ChartTip({
  row,
  series,
  format,
  percent,
  better,
  previousLabel,
  heading,
  notes,
}: {
  row: Row;
  series: TrendSeries[];
  format: (value: number) => string;
  percent: boolean;
  better: "up" | "down" | "none";
  previousLabel: string;
  heading: string;
  notes: TrendAnnotation[];
}) {
  const total = Number(row.__total ?? 0);
  const prev = row.__prev === null ? null : Number(row.__prev);
  const many = series.length > 1;
  return (
    <div className="o-viz-tip">
      <div className="o-viz-tip-head">
        {heading}
        {row.__partial ? <small>so far</small> : null}
      </div>
      {series.map((s) => {
        const raw = row[`${s.key}__raw`];
        return (
          <div key={s.key} className="o-viz-tip-row">
            <span>
              <span className="o-dot" style={cssVars({ "--c": s.color })} />
              {s.label}
            </span>
            {percent ? (
              <span className="o-muted">
                {raw == null ? "–" : format(Number(raw))}
              </span>
            ) : null}
            <b>
              {raw == null
                ? "–"
                : percent
                  ? fmtPercent(total > 0 ? Number(raw) / total : 0)
                  : format(Number(raw))}
            </b>
          </div>
        );
      })}
      {prev !== null ? (
        <div className={many ? "o-viz-tip-sep" : undefined}>
          {many ? (
            <div className="o-viz-tip-row">
              <span>Total</span>
              <b>{format(total)}</b>
            </div>
          ) : null}
          <div className="o-viz-tip-row">
            <span>
              <span
                className="o-dot"
                style={cssVars({ "--c": "var(--o-chart-prev)" })}
              />
              {previousLabel}
            </span>
            <span className="o-muted">{format(prev)}</span>
            <Delta
              delta={{
                current: total,
                previous: prev,
                better,
                partial: Boolean(row.__partial),
              }}
            />
          </div>
        </div>
      ) : null}
      {notes.length > 0 ? (
        <div className="o-viz-tip-sep">
          {notes.map((note) => (
            <div key={note.label} className="o-viz-tip-note">
              {note.label}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Names the series (two or more), the previous line and the dashed part
 *  when they are drawn. */
export function TrendLegend({
  series,
  previousLabel,
  partial,
}: {
  series: TrendSeries[];
  previousLabel: string | null;
  partial: boolean;
}) {
  const hasPrev = previousLabel !== null;
  if (series.length < 2 && !hasPrev && !partial) return null;
  return (
    <div className="o-viz-legend">
      {series.length > 1
        ? series.map((s) => (
            <span key={s.key}>
              <i className="o-viz-swatch" style={cssVars({ "--c": s.color })} />
              {s.label}
            </span>
          ))
        : null}
      {hasPrev ? (
        <span>
          <i
            className="o-viz-swatch o-line"
            style={cssVars({ "--c": "var(--o-chart-prev)" })}
          />
          {previousLabel}
        </span>
      ) : null}
      {partial ? (
        <span>
          <i
            className="o-viz-swatch o-dash"
            style={cssVars({ "--c": "var(--o-ink-3)" })}
          />
          Still coming in
        </span>
      ) : null}
    </div>
  );
}

/** The y axis: from 0 to a nice top (0–100 in percent mode), with no more
 *  ticks than the chart's height fits, so the axis never drops its 0. */
export function yScale(
  rows: Row[],
  series: TrendSeries[],
  stacked: boolean,
  percent: boolean,
  height: number,
) {
  if (percent)
    return {
      domain: [0, 100] as [number, number],
      ticks: height < 160 ? [0, 50, 100] : [0, 25, 50, 75, 100],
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
  let ticks = niceTicks(Math.max(max, integer ? 4 : 0), integer);
  // About 22px a tick in the plot (the height less the x axis and margin).
  const fits = Math.max(3, Math.floor((height - 32) / 22) + 1);
  while (ticks.length > fits) {
    const step = (ticks[1] ?? 1) * 2;
    const top = ticks.at(-1) ?? 1;
    ticks = [0];
    while ((ticks.at(-1) ?? 0) < top) {
      ticks.push(Number(((ticks.at(-1) ?? 0) + step).toFixed(6)));
    }
  }
  return { domain: [0, ticks.at(-1) ?? 1] as [number, number], ticks };
}

// Series keys are labels ("AI Assistant"); an SVG id can't hold spaces.
export function svgId(key: string): string {
  return key.replace(/[^\w-]/g, "_");
}

/** Stacked: a band's own top edge, drawn over all the fills. */
export function edgeLine(
  s: TrendSeries,
  part: "solid" | "dash",
  curve: "linear" | "monotone",
) {
  return (
    <Line
      key={`${s.key}-${part}-edge`}
      dataKey={`${s.key}__edge_${part}`}
      type={curve}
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
