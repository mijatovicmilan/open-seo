import type { ReactNode } from "react";
import { ChartLineIcon } from "@phosphor-icons/react";
import { fmtInt, Seg, SectionMessage } from "@/client/components/optic";
import {
  TimeSeriesChart,
  type ChartPoint,
  type ChartSeries,
} from "@/client/features/charts/TimeSeriesChart";
import {
  HUB_REVENUE_RANGES,
  type HubRevenueRange,
} from "@/types/schemas/hub-revenue";
import {
  formatMajor,
  formatMoney,
  toMajor,
  type RevenueDayTotals,
  type RevenueTotals,
} from "./revenueSummary";
import { SANDBOX_LABEL, SANDBOX_TITLE } from "../hubStatus";

// Seenly growth hub, area E (fork feature, see FORK-CHANGES.md): the
// Revenue screen's summary: the period's numbers, then revenue, new
// subscriptions and new trials per day, with a legend for the three lines.
// Numbers from a billing sandbox are tagged as test data by the title and
// under every number.

const rangeLabel = (days: HubRevenueRange) => `${days} days`;

const dayLabel = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    ...options,
    timeZone: "UTC",
  });

const count = (value: number) => fmtInt(Math.round(value));

function chartSeries(currency: string): ChartSeries[] {
  return [
    {
      key: "revenue",
      color: "var(--chart-1)",
      metric: {
        name: `Revenue (${currency})`,
        integer: false,
        format: (value) => formatMajor(value, currency),
        minTop: 10,
      },
    },
    {
      key: "newSubscriptions",
      color: "var(--chart-2)",
      metric: {
        name: "New subscriptions",
        integer: true,
        format: count,
        minTop: 4,
      },
    },
    {
      key: "newTrials",
      color: "var(--chart-3)",
      metric: { name: "New trials", integer: true, format: count, minTop: 4 },
    },
  ];
}

function chartPoints(
  days: RevenueDayTotals[],
  currency: string,
  today: string,
): ChartPoint[] {
  return days.map((day) => ({
    key: day.date,
    label: dayLabel(day.date, {
      weekday: "short",
      month: "short",
      day: "numeric",
    }),
    tick: dayLabel(day.date, { month: "short", day: "numeric" }),
    values: {
      revenue: toMajor(day.revenue, currency),
      newSubscriptions: day.newSubscriptions,
      newTrials: day.newTrials,
    },
    partial: day.date === today,
    partialNote: day.date === today ? "today so far" : undefined,
  }));
}

function Metric({
  label,
  value,
  note,
  help,
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  help?: string;
}) {
  return (
    <div className="o-metric" title={help}>
      <dt>{label}</dt>
      {/* As tall as a number, so the ghost holds its place. */}
      <dd className="min-h-8">
        {value === undefined ? (
          <span className="o-ghost" style={{ width: 72, height: 24 }} />
        ) : (
          <span className={value === "–" ? "o-v o-nil" : "o-v"}>{value}</span>
        )}
        {note ? <span className="o-u">{note}</span> : null}
      </dd>
    </div>
  );
}

export function RevenueOverview({
  days,
  setDays,
  currency,
  currencies,
  setCurrency,
  totals,
  daily,
  today,
  testData,
}: {
  days: HubRevenueRange;
  setDays: (days: HubRevenueRange) => void;
  currency: string;
  currencies: string[];
  setCurrency: (currency: string) => void;
  /** undefined while the first answer loads. */
  totals: RevenueTotals | undefined;
  daily: RevenueDayTotals[];
  today: string;
  /** Set when a connected source reads its sandbox: `only` when every
   *  number is test data. */
  testData: { only: boolean; labels: string[] } | null;
}) {
  const testNote = testData
    ? testData.only
      ? "test data"
      : "includes test data"
    : null;
  const noted = (note: string | null) =>
    [note, testNote].filter(Boolean).join(" · ") || null;
  const quiet =
    totals !== undefined &&
    daily.every(
      (day) =>
        day.revenue === 0 &&
        day.newSubscriptions === 0 &&
        day.newTrials === 0 &&
        day.refundCount === 0,
    );
  const series = chartSeries(currency);
  return (
    <section
      className="o-panel o-thick o-cast"
      aria-labelledby="hub-rev-period"
    >
      <div className="o-ov-top">
        <div className="o-ov-head o-hub-wrap">
          <h2 id="hub-rev-period">Last {rangeLabel(days)}</h2>
          {testData ? (
            <span
              className="o-ws-status"
              data-tone="warn"
              title={
                testData.only
                  ? SANDBOX_TITLE
                  : `${testData.labels.join(" and ")} ${testData.labels.length === 1 ? "reads its" : "read their"} sandbox: those numbers are test data.`
              }
            >
              {SANDBOX_LABEL}
            </span>
          ) : null}
          <span className="o-grow" />
          {currencies.length > 1 ? (
            <Seg
              label="Currency"
              size="sm"
              value={currency}
              onChange={setCurrency}
              options={currencies.map((code) => ({ value: code, label: code }))}
            />
          ) : null}
          <Seg
            label="Period"
            size="sm"
            value={days}
            onChange={setDays}
            options={HUB_REVENUE_RANGES.map((value) => ({
              value,
              label: rangeLabel(value),
            }))}
          />
        </div>
        <dl className="o-metrics">
          <Metric
            label="Revenue"
            help="What customers paid, without tax, before refunds."
            value={totals && formatMoney(totals.revenue, currency)}
            note={noted(
              totals && totals.refunds > 0
                ? `${formatMoney(totals.refunds, currency)} refunded`
                : null,
            )}
          />
          <Metric
            label="New subscriptions"
            help="Subscriptions with their first paid charge in the period."
            value={totals && fmtInt(totals.newSubscriptions)}
            note={noted(
              totals?.trialConversions
                ? `${fmtInt(totals.trialConversions)} from trials`
                : null,
            )}
          />
          <Metric
            label="New trials"
            value={totals && fmtInt(totals.newTrials)}
            note={noted(null)}
          />
          <Metric
            label="Active subscriptions"
            help="Paying subscriptions today, trials not included."
            value={totals && fmtInt(totals.activeSubscriptions)}
            note={noted(null)}
          />
          <Metric
            label="Refunds"
            value={totals && fmtInt(totals.refundCount)}
            note={noted(null)}
          />
        </dl>
      </div>
      {quiet ? (
        <SectionMessage
          divider
          compact
          icon={ChartLineIcon}
          title="A quiet period"
        >
          No payments, subscriptions or trials in the last {rangeLabel(days)}.
        </SectionMessage>
      ) : (
        <div className="o-trend-wrap">
          <TimeSeriesChart
            points={chartPoints(daily, currency, today)}
            series={series}
          />
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-(--o-ink-2)">
            {series.map((item) => (
              <span key={item.key} className="inline-flex items-center gap-1.5">
                <span
                  className="size-2.5 rounded-[3px]"
                  style={{ background: item.color }}
                />
                {item.metric.name}
              </span>
            ))}
            <span>Dotted: today, so far (UTC)</span>
          </div>
        </div>
      )}
    </section>
  );
}
