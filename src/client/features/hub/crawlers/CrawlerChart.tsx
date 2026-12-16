import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { cssVars, fmtInt } from "@/client/components/optic";
import { niceTicks } from "@/client/features/charts/TimeSeriesChart";
import { useChartWidth } from "@/client/features/charts/useChartWidth";
import { CRAWLER_KINDS, type CrawlerKind } from "@/types/schemas/hub-crawlers";
import { KIND_COLOR, KIND_LABEL, type CrawlerOverview } from "./crawlerQueries";

// Seenly growth hub, Crawlers (fork feature, see FORK-CHANGES.md): crawler
// requests per UTC day, stacked by kind of bot. Today is faded: it is
// still filling.

const HEIGHT = 200;
const TICK = {
  fontSize: 12,
  fontFamily: "var(--o-font)",
  fill: "var(--o-ink-3)",
};

export function dayLabel(date: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function CrawlerChart({
  daily,
  today,
  loading = false,
}: {
  daily: CrawlerOverview["daily"];
  today: string;
  /** The chart's frame and a legend of every kind, while the days load. */
  loading?: boolean;
}) {
  const { containerRef, width } = useChartWidth();
  const shown = loading
    ? [...CRAWLER_KINDS]
    : CRAWLER_KINDS.filter((kind) => daily.some((day) => day.values[kind] > 0));
  const data = daily.map((day) => ({ date: day.date, ...day.values }));
  const top = Math.max(
    5,
    ...daily.map((day) =>
      shown.reduce((sum, kind) => sum + day.values[kind], 0),
    ),
  );
  const ticks = niceTicks(top, true);

  return (
    <div className="space-y-2">
      <div
        ref={containerRef}
        className="w-full min-w-0"
        style={{ height: HEIGHT }}
      >
        {width > 0 && !loading ? (
          <BarChart
            width={width}
            height={HEIGHT}
            data={data}
            margin={{ top: 8, right: 4, bottom: 0, left: 0 }}
            accessibilityLayer={false}
          >
            <CartesianGrid vertical={false} stroke="var(--o-line)" />
            <XAxis
              dataKey="date"
              tickFormatter={dayLabel}
              tick={TICK}
              tickLine={false}
              axisLine={false}
              minTickGap={24}
              height={24}
            />
            <YAxis
              domain={[0, ticks.at(-1) ?? top]}
              ticks={ticks}
              allowDecimals={false}
              tick={TICK}
              tickLine={false}
              axisLine={false}
              tickFormatter={(value: number) => fmtInt(value)}
              width={fmtInt(ticks.at(-1) ?? top).length * 7 + 10}
            />
            <Tooltip
              cursor={{ fill: "var(--o-hover)" }}
              content={({ active, label }) => {
                const day = daily.find((entry) => entry.date === label);
                if (!active || !day) return null;
                return (
                  <DayTip
                    day={day}
                    kinds={shown}
                    partial={day.date === today}
                  />
                );
              }}
            />
            {shown.map((kind: CrawlerKind) => (
              <Bar
                key={kind}
                dataKey={kind}
                stackId="crawls"
                fill={KIND_COLOR[kind]}
                maxBarSize={18}
                isAnimationActive={false}
              >
                {data.map((day) => (
                  <Cell
                    key={day.date}
                    fillOpacity={day.date === today ? 0.45 : 1}
                  />
                ))}
              </Bar>
            ))}
          </BarChart>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-(--o-ink-2)">
        {shown.map((kind) => (
          <span key={kind} className="inline-flex items-center gap-1.5">
            <span
              className="size-2.5 rounded-[3px]"
              style={{ background: KIND_COLOR[kind] }}
            />
            {KIND_LABEL[kind]}
          </span>
        ))}
        <span>Faded: today, so far (UTC)</span>
      </div>
    </div>
  );
}

function DayTip({
  day,
  kinds,
  partial,
}: {
  day: CrawlerOverview["daily"][number];
  kinds: CrawlerKind[];
  partial: boolean;
}) {
  const total = kinds.reduce((sum, kind) => sum + day.values[kind], 0);
  return (
    <div className="o-thick o-cast relative isolate rounded-(--o-r-ctl) bg-(--o-float-face) px-3 py-2.5 font-(family-name:--o-font) text-xs leading-5 text-(--o-ink) backdrop-blur-[28px]">
      <div className="mb-1 flex justify-between gap-4 font-semibold">
        <span>
          {dayLabel(day.date)}
          {partial ? " (so far)" : ""}
        </span>
        <span className="tabular-nums">{fmtInt(total)}</span>
      </div>
      {kinds.map((kind) => (
        <div key={kind} className="flex justify-between gap-4">
          <span className="flex items-center gap-2 text-(--o-ink-2)">
            <span
              className="o-dot"
              style={cssVars({ "--c": KIND_COLOR[kind] })}
            />
            {KIND_LABEL[kind]}
          </span>
          <span className="font-semibold tabular-nums">
            {fmtInt(day.values[kind])}
          </span>
        </div>
      ))}
    </div>
  );
}
