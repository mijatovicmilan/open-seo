import { KpiBoard, type KpiTile } from "../viz/KpiBoard";
import { fmtCount, fmtPercent } from "../viz/format";
import { dayPoints } from "./revenueModel";
import {
  formatMajorShort,
  toMajor,
  type RevenueDayTotals,
  type RevenueTotals,
} from "./revenueSummary";

// Seenly growth hub, area E (fork feature, see FORK-CHANGES.md): the top
// of the Revenue screen: six numbers against the span before, and the
// chosen one per day. Refunds are better when they go down.

type Metric = {
  id: string;
  label: string;
  info: string;
  color: string;
  better: "up" | "down";
  /** The period's number from its totals. */
  total: (totals: RevenueTotals) => number | null;
  /** The number per day, for the chart; none for a rate. */
  day?: (day: RevenueDayTotals) => number | null;
  format?: (value: number) => string;
  kind?: "area" | "line";
  /** What the change is worked out on, when not the number itself. */
  compare?: (totals: RevenueTotals) => number | null;
};

function metrics(currency: string): Metric[] {
  return [
    {
      id: "revenue",
      label: "Revenue",
      info: `What customers paid, without tax, before refunds, in ${currency}. Days are UTC.`,
      color: "var(--o-chart-1)",
      better: "up",
      total: (totals) => toMajor(totals.revenue, currency),
      // Minor units, so $11.52 → $749.74 reads as a percentage, not "+738".
      compare: (totals) => totals.revenue,
      day: (day) => toMajor(day.revenue, currency),
      format: (value) => formatMajorShort(value, currency),
    },
    {
      id: "newSubscriptions",
      label: "New subs",
      info: "New subscriptions: their first paid charge was in the period, trial conversions included.",
      color: "var(--o-chart-7)",
      better: "up",
      total: (totals) => totals.newSubscriptions,
      day: (day) => day.newSubscriptions,
    },
    {
      id: "newTrials",
      label: "Trials",
      info: "Free trials started in the period.",
      color: "var(--o-chart-3)",
      better: "up",
      total: (totals) => totals.newTrials,
      day: (day) => day.newTrials,
    },
    {
      id: "trialToPaid",
      label: "Trial → paid",
      info: "Trials that became paid subscriptions in the period, per trial started in it. Trials started near the end have not had their chance yet.",
      color: "var(--o-chart-3)",
      better: "up",
      total: (totals) =>
        totals.trialConversions === null || totals.newTrials === 0
          ? null
          : totals.trialConversions / totals.newTrials,
      format: fmtPercent,
      // Scaled, so the change reads as a relative percentage; none when
      // no trial turned paid before.
      compare: (totals) =>
        totals.trialConversions === null || totals.newTrials === 0
          ? null
          : (totals.trialConversions / totals.newTrials) * 10_000 || null,
    },
    {
      id: "active",
      label: "Active subs",
      info: "Active subscriptions: paying at the end of the period, trials not included.",
      color: "var(--o-chart-6)",
      better: "up",
      total: (totals) => totals.activeSubscriptions,
      day: (day) => day.activeSubscriptions,
      kind: "line",
    },
    {
      id: "refunds",
      label: "Refunds",
      info: "Payments refunded in the period. Fewer is better.",
      color: "var(--o-chart-8)",
      better: "down",
      total: (totals) => totals.refundCount,
      day: (day) => day.refundCount,
    },
  ];
}

export function RevenueBoard({
  days,
  currency,
  totals,
  previousTotals,
  daily,
  previousDaily,
  today,
}: {
  days: number;
  currency: string;
  /** undefined while the first answer loads. */
  totals: RevenueTotals | undefined;
  previousTotals: RevenueTotals | undefined;
  daily: RevenueDayTotals[];
  previousDaily: RevenueDayTotals[];
  today: string;
}) {
  // Six tiles leave no room for the words on each; the toolbar above
  // says what the changes compare with.
  const compareText = "";
  const tiles = metrics(currency).map((metric): KpiTile => {
    if (!totals) {
      return {
        id: metric.id,
        label: metric.label,
        value: null,
        state: "loading",
      };
    }
    const value = metric.total(totals);
    const pick = metric.day;
    const points = pick ? dayPoints(daily, previousDaily, today, pick) : null;
    return {
      id: metric.id,
      label: metric.label,
      value,
      format: metric.format ?? fmtCount,
      info: metric.info,
      color: metric.color,
      delta: {
        current: metric.compare ? metric.compare(totals) : value,
        previous: previousTotals
          ? (metric.compare ?? metric.total)(previousTotals)
          : null,
        better: metric.better,
      },
      spark: pick
        ? daily.flatMap((day) => {
            const v = pick(day);
            return v === null ? [] : [v];
          })
        : undefined,
      trend: points
        ? {
            points,
            kind: metric.kind,
            series: [
              { key: "value", label: metric.label, color: metric.color },
            ],
            format: metric.format,
            better: metric.better,
            previousLabel: `Previous ${days} days`,
          }
        : undefined,
    };
  });
  return (
    <div className="o-biz-kpi">
      <KpiBoard label="Revenue numbers" compareText={compareText} tiles={tiles}>
        <p className="o-biz-foot">
          Days are UTC. Today is still coming in, drawn dashed.
        </p>
      </KpiBoard>
    </div>
  );
}
