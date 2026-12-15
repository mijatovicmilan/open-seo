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
import {
  CHANNEL_COLORS,
  OTHER_CHANNEL,
  OTHER_COLOR,
  type TrafficOverview,
} from "./trafficQueries";

// Seenly growth hub, Traffic (fork feature, see FORK-CHANGES.md): sessions
// per day, stacked by channel, on one scale so the channels compare. The
// last day is today, so far, and drawn faded.

const TICK = {
  fontSize: 12,
  fontFamily: "var(--o-font)",
  fill: "var(--o-ink-3)",
};
const HEIGHT = 184;

function shortDay(date: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

type Series = { key: string; label: string; color: string };

export function ChannelChart({ overview }: { overview: TrafficOverview }) {
  const { containerRef, width } = useChartWidth();
  const named = new Set(CHANNEL_COLORS.map((entry) => entry.channel));
  const present = new Set(overview.channels.map((row) => row.channel));
  const series: Series[] = [
    ...CHANNEL_COLORS.filter((entry) => present.has(entry.channel)).map(
      (entry) => ({
        key: entry.channel,
        label: entry.channel,
        color: entry.color,
      }),
    ),
    ...(overview.channels.some((row) => !named.has(row.channel))
      ? [{ key: OTHER_CHANNEL, label: "Other", color: OTHER_COLOR }]
      : []),
  ];
  const data = overview.daily.map((day, index) => {
    const row: Record<string, number | string | boolean> = {
      date: day.date,
      today: index === overview.daily.length - 1,
    };
    let total = 0;
    for (const [channel, sessions] of Object.entries(day.sessions)) {
      const key = named.has(channel) ? channel : OTHER_CHANNEL;
      row[key] = (Number(row[key]) || 0) + sessions;
      total += sessions;
    }
    row.total = total;
    return row;
  });
  const top = Math.max(4, ...data.map((row) => Number(row.total)));
  const ticks = niceTicks(top, true);

  return (
    <div className="space-y-2">
      <div
        ref={containerRef}
        className="w-full min-w-0"
        style={{ height: HEIGHT }}
      >
        {width > 0 ? (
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
              tickFormatter={shortDay}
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
              width={`${ticks.at(-1) ?? top}`.length * 7 + 10}
            />
            <Tooltip
              cursor={{ fill: "var(--o-hover)" }}
              content={({ active, label }) => {
                const row = data.find((entry) => entry.date === label);
                if (!active || !row) return null;
                return (
                  <div className="o-thick o-cast relative isolate rounded-(--o-r-ctl) bg-(--o-float-face) px-3 py-2.5 font-(family-name:--o-font) text-xs leading-5 text-(--o-ink) backdrop-blur-[28px]">
                    <div className="mb-1 font-semibold">
                      {shortDay(String(row.date))}
                      {row.today ? " (so far)" : ""}
                    </div>
                    {series.map((item) => (
                      <div
                        key={item.key}
                        className="flex justify-between gap-4"
                      >
                        <span className="flex items-center gap-2 text-(--o-ink-2)">
                          <span
                            className="o-dot"
                            style={cssVars({ "--c": item.color })}
                          />
                          {item.label}
                        </span>
                        <span className="font-semibold tabular-nums">
                          {fmtInt(Number(row[item.key]) || 0)}
                        </span>
                      </div>
                    ))}
                    <div className="mt-1 flex justify-between gap-4 border-t border-(--o-line) pt-1">
                      <span className="text-(--o-ink-2)">Sessions</span>
                      <span className="font-semibold tabular-nums">
                        {fmtInt(Number(row.total))}
                      </span>
                    </div>
                  </div>
                );
              }}
            />
            {series.map((item) => (
              <Bar
                key={item.key}
                dataKey={item.key}
                stackId="sessions"
                fill={item.color}
                maxBarSize={16}
                isAnimationActive={false}
              >
                {data.map((row) => (
                  <Cell
                    key={String(row.date)}
                    fillOpacity={row.today ? 0.45 : 1}
                  />
                ))}
              </Bar>
            ))}
          </BarChart>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-(--o-ink-2)">
        {series.map((item) => (
          <span key={item.key} className="inline-flex items-center gap-1.5">
            <span
              className="size-2.5 rounded-[3px]"
              style={{ background: item.color }}
            />
            {item.label}
          </span>
        ))}
        <span>Faded: today, so far</span>
      </div>
    </div>
  );
}
