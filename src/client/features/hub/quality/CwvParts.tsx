import {
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { cssVars } from "@/client/components/optic";
import { InfoTip } from "@/client/features/dashboard/parts";
import { useChartWidth } from "@/client/features/charts/useChartWidth";
import {
  CWV_LABEL,
  CWV_RATING_LABEL,
  CWV_THRESHOLDS,
  cwvRating,
  formatCwv,
  type CruxMetric,
} from "@/types/schemas/hub-quality";
import { fmtDay, fmtPercent } from "../viz/format";

// Seenly growth hub, area F (Quality): Core Web Vitals drawn against
// Google's thresholds. A bullet per metric: the good, needs-improvement
// and poor zones as faint bands and the 75th percentile as a marker. A
// week-by-week line over the same faint bands, with the site's marks.

export const RATING_COLOR = {
  good: "var(--o-good)",
  ni: "var(--o-warn)",
  poor: "var(--o-bad)",
} as const;

export const CWV_HELP: Record<CruxMetric, string> = {
  lcp: "Largest Contentful Paint: when the main content has loaded. Good is 2.5 s or less.",
  inp: "Interaction to Next Paint: how quickly the page answers taps and clicks. Good is 200 ms or less.",
  cls: "Cumulative Layout Shift: how much the page jumps while it loads. Good is 0.1 or less.",
  fcp: "First Contentful Paint: when the first text or image appears. Good is 1.8 s or less.",
  ttfb: "Time to First Byte: how fast the server starts answering. Good is 0.8 s or less.",
};

/** The scale's end: past the poor line, and past the value. */
function scaleTop(metric: CruxMetric, value: number): number {
  const poor = CWV_THRESHOLDS[metric][1];
  return Math.max(poor * 1.4, value * 1.15);
}

export function CwvBullet({
  metric,
  p75,
  good,
}: {
  metric: CruxMetric;
  p75: number | null;
  /** The share of visits that were good (0..1). */
  good: number | null;
}) {
  const [goodAt, poorAt] = CWV_THRESHOLDS[metric];
  const top = scaleTop(metric, p75 ?? 0);
  const at = (value: number) => `${Math.min(100, (value / top) * 100)}%`;
  const rating = p75 === null ? null : cwvRating(metric, p75);
  return (
    <div className="o-cwv-row">
      <div className="o-cwv-head">
        <span className="o-cwv-name">{CWV_LABEL[metric]}</span>
        <InfoTip label={`About ${CWV_LABEL[metric]}`}>
          {CWV_HELP[metric]}
        </InfoTip>
        {rating ? (
          <span
            className="o-cwv-rating"
            style={cssVars({ "--c": RATING_COLOR[rating] })}
          >
            {CWV_RATING_LABEL[rating]}
          </span>
        ) : null}
        <span className="o-cwv-value o-tnum">
          {p75 === null ? "–" : formatCwv(metric, p75)}
        </span>
      </div>
      <div
        className="o-cwv-bullet"
        role="img"
        aria-label={
          p75 === null
            ? `${CWV_LABEL[metric]}: no data`
            : `${CWV_LABEL[metric]} p75 ${formatCwv(metric, p75)}, ${rating ? CWV_RATING_LABEL[rating] : ""}`
        }
        style={cssVars({ "--g": at(goodAt), "--p": at(poorAt) })}
      >
        {p75 === null ? null : (
          <>
            <span className="o-cwv-measure" style={{ width: at(p75) }} />
            <span className="o-cwv-marker" style={{ left: at(p75) }} />
          </>
        )}
      </div>
      <div className="o-cwv-foot">
        <span>{good === null ? "" : `${fmtPercent(good)} of visits good`}</span>
        <span className="o-cwv-limits o-tnum">
          {formatCwv(metric, goodAt)} · {formatCwv(metric, poorAt)}
        </span>
      </div>
    </div>
  );
}

export type CwvPoint = {
  key: string;
  p75: number | null;
  /** The site's marks in the week before this point. */
  notes: string[];
};

const TICK = {
  fontSize: 12,
  fontFamily: "var(--o-font)",
  fill: "var(--o-ink-3)",
};

export function CwvTrend({
  metric,
  points,
  height = 300,
}: {
  metric: CruxMetric;
  points: CwvPoint[];
  height?: number;
}) {
  const { containerRef, width } = useChartWidth();
  const [goodAt, poorAt] = CWV_THRESHOLDS[metric];
  const max = Math.max(0, ...points.map((p) => p.p75 ?? 0));
  const top = scaleTop(metric, max);
  const format = (value: number) => formatCwv(metric, value);
  return (
    <div
      ref={containerRef}
      className="o-viz-chart"
      style={{ height }}
      role="group"
      aria-label={`${CWV_LABEL[metric]} week by week`}
    >
      {width > 0 ? (
        <ComposedChart
          width={width}
          height={height}
          data={points}
          margin={{ top: 8, right: 4, bottom: 0, left: 0 }}
        >
          <ReferenceArea
            y1={0}
            y2={goodAt}
            fill="var(--o-good)"
            fillOpacity={0.07}
            ifOverflow="hidden"
          />
          <ReferenceArea
            y1={goodAt}
            y2={poorAt}
            fill="var(--o-warn)"
            fillOpacity={0.07}
            ifOverflow="hidden"
          />
          <ReferenceArea
            y1={poorAt}
            y2={top}
            fill="var(--o-bad)"
            fillOpacity={0.07}
            ifOverflow="hidden"
          />
          <CartesianGrid vertical={false} stroke="var(--o-chart-grid)" />
          <XAxis
            dataKey="key"
            tickFormatter={fmtDay}
            tick={TICK}
            tickLine={false}
            axisLine={false}
            minTickGap={28}
            height={24}
            tickMargin={6}
          />
          <YAxis
            domain={[0, top]}
            ticks={[0, goodAt, poorAt]}
            tickFormatter={format}
            tick={TICK}
            tickLine={false}
            axisLine={false}
            width={52}
          />
          {points
            .filter((point) => point.notes.length > 0)
            .map((point) => (
              <ReferenceLine
                key={point.key}
                x={point.key}
                stroke="var(--o-ink-3)"
                strokeDasharray="2 3"
              />
            ))}
          <Tooltip
            cursor={{ stroke: "var(--o-chart-cursor)", strokeWidth: 1 }}
            isAnimationActive={false}
            content={({ active, label }) => {
              const point = points.find((p) => p.key === label);
              if (!active || !point) return null;
              const rating =
                point.p75 === null ? null : cwvRating(metric, point.p75);
              return (
                <div className="o-viz-tip">
                  <div className="o-viz-tip-head">
                    28 days to {fmtDay(point.key)}
                  </div>
                  <div className="o-viz-tip-row">
                    <span>{CWV_LABEL[metric]} p75</span>
                    <b>{point.p75 === null ? "–" : format(point.p75)}</b>
                  </div>
                  {rating ? (
                    <div className="o-viz-tip-row">
                      <span>{CWV_RATING_LABEL[rating]}</span>
                    </div>
                  ) : null}
                  {point.notes.map((note) => (
                    <div key={note} className="o-viz-tip-note">
                      {note}
                    </div>
                  ))}
                </div>
              );
            }}
          />
          <Line
            dataKey="p75"
            type="monotone"
            stroke="var(--o-chart-1)"
            strokeWidth={2}
            dot={points.length < 3 ? { r: 3 } : false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--o-slab-solid)" }}
            connectNulls={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      ) : null}
    </div>
  );
}
