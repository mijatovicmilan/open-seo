import { reverse } from "remeda";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { cssVars, Panel, PanelHead } from "@/client/components/optic";
import { Ghost, InfoTip } from "@/client/features/dashboard/parts";
import { niceTicks } from "@/client/features/charts/TimeSeriesChart";
import { useChartWidth } from "@/client/features/charts/useChartWidth";
import { fmtCount, fmtPercent } from "../viz/format";
import { gainsBuckets, type GainsBucket } from "./revenueModel";
import {
  formatMoney,
  type RevenueDayTotals,
  type RevenueTotals,
} from "./revenueSummary";

// Seenly growth hub, area E (fork feature, see FORK-CHANGES.md): why the
// numbers moved. Gains (new subscriptions, split by whether they started
// as a trial) stand above zero and refunds hang below it, per day or per
// week: the one place on the hub where bars are the right shape. Beside
// it, trials against the trials that turned paid.

const SERIES = [
  { key: "direct", label: "New, direct", color: "var(--o-chart-7)" },
  { key: "fromTrials", label: "New, from a trial", color: "var(--o-chart-3)" },
  { key: "refunds", label: "Refunds", color: "var(--o-chart-8)" },
] as const;

const TICK = {
  fontSize: 12,
  fontFamily: "var(--o-font)",
  fill: "var(--o-ink-3)",
};
const HEIGHT = 220;

function GainsTip({ bucket }: { bucket: GainsBucket }) {
  const net = bucket.direct + bucket.fromTrials + bucket.refunds;
  return (
    <div className="o-viz-tip">
      <div className="o-viz-tip-head">{bucket.label}</div>
      {SERIES.map((s) => (
        <div key={s.key} className="o-viz-tip-row">
          <span>
            <span className="o-dot" style={cssVars({ "--c": s.color })} />
            {s.label}
          </span>
          <b>{fmtCount(Math.abs(bucket[s.key]))}</b>
        </div>
      ))}
      <div className="o-viz-tip-row o-viz-tip-sep">
        <span>Net</span>
        <b>{net > 0 ? `+${fmtCount(net)}` : fmtCount(net)}</b>
      </div>
    </div>
  );
}

function GainsChart({ buckets }: { buckets: GainsBucket[] }) {
  const { containerRef, width } = useChartWidth();
  const top = Math.max(1, ...buckets.map((b) => b.direct + b.fromTrials));
  const bottom = Math.max(0, ...buckets.map((b) => -b.refunds));
  const up = niceTicks(Math.max(top, 4), true);
  const down = bottom > 0 ? niceTicks(bottom, true) : [0];
  const ticks = [...reverse(down.slice(1).map((t) => -t)), ...up];
  const domain: [number, number] = [-(down.at(-1) ?? 0), up.at(-1) ?? 1];
  return (
    <div>
      <div
        ref={containerRef}
        className="o-viz-chart"
        style={{ height: HEIGHT }}
        role="group"
        aria-label="New subscriptions and refunds"
      >
        {width > 0 ? (
          <BarChart
            width={width}
            height={HEIGHT}
            data={buckets}
            stackOffset="sign"
            margin={{ top: 8, right: 4, bottom: 0, left: 0 }}
            barCategoryGap="24%"
          >
            <CartesianGrid vertical={false} stroke="var(--o-chart-grid)" />
            <XAxis
              dataKey="key"
              tickFormatter={(key: string) =>
                buckets
                  .find((b) => b.key === key)
                  ?.label.replace("Week of ", "") ?? key
              }
              tick={TICK}
              tickLine={false}
              axisLine={false}
              minTickGap={20}
              height={24}
              tickMargin={6}
            />
            <YAxis
              domain={domain}
              ticks={ticks}
              tickFormatter={(value: number) => fmtCount(Math.abs(value))}
              tick={TICK}
              tickLine={false}
              axisLine={false}
              width={32}
            />
            <ReferenceLine y={0} stroke="var(--o-line-2)" />
            <Tooltip
              cursor={{ fill: "var(--o-hover)" }}
              isAnimationActive={false}
              content={({ active, label }) => {
                const bucket = buckets.find((b) => b.key === label);
                return active && bucket ? <GainsTip bucket={bucket} /> : null;
              }}
            />
            {SERIES.map((s) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                stackId="flow"
                fill={s.color}
                radius={s.key === "refunds" ? [0, 0, 3, 3] : 0}
                maxBarSize={28}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        ) : null}
      </div>
      <div className="o-viz-legend">
        {SERIES.map((s) => (
          <span key={s.key}>
            <span
              className="o-viz-swatch"
              style={cssVars({ "--c": s.color })}
            />
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function GainsPanel({
  daily,
  loading,
}: {
  daily: RevenueDayTotals[];
  loading: boolean;
}) {
  const buckets = gainsBuckets(daily);
  const quiet = buckets.every(
    (b) => b.direct === 0 && b.fromTrials === 0 && b.refunds === 0,
  );
  return (
    <Panel className="o-viz-card" labelledBy="rev-gains">
      <PanelHead
        id="rev-gains"
        title="Gains and losses"
        actions={
          <InfoTip label="About gains and losses">
            New subscriptions above the line, split by whether they started as a
            trial; refunds below it.{" "}
            {daily.length > 31 ? "Per week." : "Per day."}
          </InfoTip>
        }
      />
      <div className="o-viz-card-body o-biz-pad">
        {loading ? (
          <div
            className="o-viz-chart o-viz-chart-ghost"
            style={{ height: HEIGHT }}
            aria-busy
          />
        ) : quiet ? (
          <div
            className="o-viz-chart o-viz-chart-empty"
            style={{ height: HEIGHT }}
          >
            <p>No new subscriptions or refunds in this period.</p>
          </div>
        ) : (
          <GainsChart buckets={buckets} />
        )}
      </div>
    </Panel>
  );
}

export function TrialPanel({
  totals,
  currency,
}: {
  /** undefined while the first answer loads. */
  totals: RevenueTotals | undefined;
  currency: string;
}) {
  const trials = totals?.newTrials ?? 0;
  const paid = totals?.trialConversions ?? null;
  const top = Math.max(1, trials, paid ?? 0);
  const stages = [
    { key: "trials", label: "Trials started", value: totals ? trials : null },
    { key: "paid", label: "Turned paid", value: paid },
  ];
  return (
    <Panel className="o-viz-card" labelledBy="rev-trials">
      <PanelHead
        id="rev-trials"
        title="Trial → paid"
        actions={
          <InfoTip label="About trial to paid">
            Trials started in the period, and trials that became a paid
            subscription in it. Trials that started late in the period may still
            convert.
          </InfoTip>
        }
      />
      <div
        className="o-biz-funnel"
        style={cssVars({ "--c": "var(--o-chart-3)" })}
      >
        <div className="o-biz-trial-rate">
          {totals ? (
            <span className="o-tnum">
              {fmtPercent(paid === null || trials === 0 ? null : paid / trials)}
            </span>
          ) : (
            <Ghost width={72} height={24} />
          )}
          <small>of trials turned paid</small>
        </div>
        <ol className="o-biz-stages">
          {stages.map((stage, index) => (
            <li key={stage.key} className="o-biz-stage">
              {index > 0 ? <span className="o-biz-step-gap" /> : null}
              <div className="o-biz-stage-row">
                <span className="o-biz-stage-label">{stage.label}</span>
                <span className="o-biz-stage-value o-tnum">
                  {totals ? (
                    fmtCount(stage.value)
                  ) : (
                    <Ghost width={32} height={12} />
                  )}
                </span>
              </div>
              <span className="o-biz-stage-track" aria-hidden>
                <span
                  className="o-biz-stage-bar"
                  style={{
                    width: `${Math.max(0.6, ((stage.value ?? 0) / top) * 100)}%`,
                  }}
                />
              </span>
            </li>
          ))}
        </ol>
        <dl className="o-biz-mini">
          <div>
            <dt>Refunded</dt>
            <dd className="o-tnum">
              {totals ? (
                formatMoney(totals.refunds, currency)
              ) : (
                <Ghost width={48} height={12} />
              )}
            </dd>
          </div>
          <div>
            <dt>Refunds per new sub</dt>
            <dd className="o-tnum">
              {totals ? (
                fmtPercent(
                  totals.newSubscriptions > 0
                    ? totals.refundCount / totals.newSubscriptions
                    : null,
                )
              ) : (
                <Ghost width={48} height={12} />
              )}
            </dd>
          </div>
        </dl>
      </div>
    </Panel>
  );
}
