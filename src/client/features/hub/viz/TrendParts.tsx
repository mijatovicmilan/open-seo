// Seenly growth hub, charts (fork feature, see FORK-CHANGES.md): the trend
// chart's tooltip card and legend.
import { cssVars } from "@/client/components/optic";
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
