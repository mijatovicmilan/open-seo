import { useMemo, type ReactNode } from "react";
import { StorefrontIcon, WarningIcon } from "@phosphor-icons/react";
import {
  fmtInt,
  Panel,
  PanelHead,
  SectionMessage,
} from "@/client/components/optic";
import {
  TimeSeriesChart,
  type ChartPoint,
  type ChartSeries,
} from "@/client/features/charts/TimeSeriesChart";
import type { HubSource } from "@/client/features/hub/hubQueries";
import {
  STORE_LABEL,
  STORE_METRICS,
  type StoreId,
  type StoresOverview,
  type StoreSummaryData,
} from "./storesQueries";

// Seenly growth hub, Stores (fork feature, see FORK-CHANGES.md): one
// store's totals for the range and its daily page views and downloads.
// A connected store without numbers yet says why (Apple's first report is
// a day or two away; a Play grant can take a day), from its last run.

const dayLabel = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const tickLabel = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

function eachDay(from: string, to: string): string[] {
  const days: string[] = [];
  for (
    let at = Date.parse(`${from}T00:00:00Z`);
    at <= Date.parse(`${to}T00:00:00Z`);
    at += 86_400_000
  ) {
    days.push(new Date(at).toISOString().slice(0, 10));
  }
  return days;
}

function chartPoints(
  summary: StoreSummaryData,
  from: string,
  to: string,
): ChartPoint[] {
  const byDate = new Map(summary.daily.map((day) => [day.date, day]));
  return eachDay(from, to).map((date) => {
    const day = byDate.get(date);
    const reported = date <= summary.dataThrough;
    const at = new Date(`${date}T00:00:00Z`);
    return {
      key: date,
      label: dayLabel.format(at),
      tick: tickLabel.format(at),
      values: {
        pageViews: reported ? (day?.pageViews ?? 0) : null,
        downloads: reported ? (day?.downloads ?? 0) : null,
      },
    };
  });
}

const integer = (value: number) => fmtInt(value);

function seriesFor(store: StoreId): ChartSeries[] {
  const label = (key: "pageViews" | "downloads") =>
    STORE_METRICS[store].find((metric) => metric.key === key)?.label ?? key;
  return [
    {
      key: "pageViews",
      color: "var(--chart-2)",
      metric: {
        name: label("pageViews"),
        format: integer,
        integer: true,
        minTop: 5,
      },
    },
    {
      key: "downloads",
      color: "var(--chart-1)",
      metric: {
        name: label("downloads"),
        format: integer,
        integer: true,
        minTop: 5,
      },
    },
  ];
}

const throughLabel = (date: string) =>
  `through ${tickLabel.format(new Date(`${date}T00:00:00Z`))}`;

export function StorePanel({
  store,
  source,
  overview,
  headActions,
}: {
  store: StoreId;
  source: HubSource;
  overview: StoresOverview | undefined;
  /** The range control, on the first panel only. */
  headActions?: ReactNode;
}) {
  const summary = overview?.stores.find((entry) => entry.store === store);
  const points = useMemo(
    () =>
      summary && overview
        ? chartPoints(summary, overview.from, overview.to)
        : [],
    [summary, overview],
  );
  const failing = source.lastRun?.status === "error";
  // A store whose syncs never brought a day has nothing stored: its
  // message shows at once, not a skeleton of numbers that won't come.
  const waiting = !overview && source.dataThrough !== null;

  return (
    <Panel>
      <PanelHead
        title={STORE_LABEL[store]}
        count={summary ? throughLabel(summary.dataThrough) : undefined}
        actions={headActions}
      />
      {waiting ? (
        <div className="px-5 pb-5">
          <dl className="o-metrics mb-4" aria-hidden>
            {STORE_METRICS[store].map((metric) => (
              <div key={metric.key} className="o-metric">
                <dt>{metric.label}</dt>
                <dd>
                  <span className="o-v">
                    <span
                      className="o-ghost"
                      style={{ display: "inline-block", width: 64, height: 24 }}
                    />
                  </span>
                </dd>
              </div>
            ))}
          </dl>
          <span
            className="o-ghost block"
            style={{ width: "100%", height: 200 }}
          />
        </div>
      ) : summary ? (
        <div className="px-5 pb-5">
          <dl className="o-metrics mb-4">
            {STORE_METRICS[store].map((metric) => (
              <div key={metric.key} className="o-metric">
                <dt>{metric.label}</dt>
                <dd>
                  <span
                    className={
                      summary.totals[metric.key] === null ? "o-v o-nil" : "o-v"
                    }
                  >
                    {fmtInt(summary.totals[metric.key])}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
          <TimeSeriesChart
            points={points}
            series={seriesFor(store)}
            height={200}
          />
        </div>
      ) : (
        <SectionMessage
          compact
          divider
          icon={failing ? WarningIcon : StorefrontIcon}
          tone={failing ? "warn" : "neutral"}
          title={
            failing
              ? `${STORE_LABEL[store]} could not be read`
              : `No ${STORE_LABEL[store]} numbers in this range yet`
          }
        >
          {source.lastRun?.message ??
            "The first sync has not run yet. It runs every morning, or use Refresh now under Integrations."}
        </SectionMessage>
      )}
    </Panel>
  );
}
