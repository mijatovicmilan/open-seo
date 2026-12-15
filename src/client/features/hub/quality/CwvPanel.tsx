import { useMemo, useState } from "react";
import { GaugeIcon } from "@phosphor-icons/react";
import { sortBy } from "remeda";
import {
  cssVars,
  DataGrid,
  Panel,
  PanelHead,
  SectionMessage,
  Seg,
  type GridColumn,
} from "@/client/components/optic";
import {
  TimeSeriesChart,
  type ChartPoint,
} from "@/client/features/charts/TimeSeriesChart";
import {
  CWV_LABEL,
  CWV_RATING_LABEL,
  CWV_THRESHOLDS,
  cwvRating,
  formatCwv,
  type CruxMetric,
} from "@/types/schemas/hub-quality";
import type { HubSource } from "../hubQueries";
import { notesByPoint } from "./annotations";
import type { QualityOverview } from "./qualityQueries";
import { shortDay } from "./qualityQueries";
import { RunState } from "./SourceStates";

// Seenly growth hub, area F (Quality): Core Web Vitals from the Chrome UX
// Report. The origin's latest 28 days per metric, its history week by week
// with the site's annotations, and the pages that have their own numbers.

type FormFactor = QualityOverview["origin"][number]["formFactor"];

const FORM_FACTORS: { value: FormFactor; label: string }[] = [
  { value: "ALL", label: "All devices" },
  { value: "PHONE", label: "Phones" },
  { value: "DESKTOP", label: "Desktops" },
];
const METRICS: readonly CruxMetric[] = ["lcp", "inp", "cls", "fcp", "ttfb"];
const CHART_METRICS: readonly CruxMetric[] = ["lcp", "inp", "cls"];
const RATING_COLOR = {
  good: "var(--o-good)",
  ni: "var(--o-warn)",
  poor: "var(--o-bad)",
} as const;
const HELP: Record<CruxMetric, string> = {
  lcp: "Largest Contentful Paint: when the main content has loaded.",
  inp: "Interaction to Next Paint: how quickly the page answers taps and clicks.",
  cls: "Cumulative Layout Shift: how much the page jumps while it loads.",
  fcp: "First Contentful Paint: when the first text or image appears.",
  ttfb: "Time to First Byte: how fast the server starts answering.",
};

function Rated({ metric, p75 }: { metric: CruxMetric; p75: number | null }) {
  if (p75 === null || p75 === undefined) {
    return <span className="text-(--o-ink-3)">–</span>;
  }
  const rating = cwvRating(metric, p75);
  return (
    <span
      className="o-band-word"
      style={cssVars({ "--c": RATING_COLOR[rating] })}
      title={CWV_RATING_LABEL[rating]}
    >
      {formatCwv(metric, p75)}
    </span>
  );
}

type PageRow = QualityOverview["pages"][number];

const PAGE_COLUMNS: GridColumn<PageRow>[] = [
  {
    id: "path",
    header: "Page",
    width: "minmax(200px, 1fr)",
    cell: (row) => (
      <span className="truncate" title={row.path}>
        {row.path}
      </span>
    ),
  },
  ...CHART_METRICS.map(
    (metric): GridColumn<PageRow> => ({
      id: metric,
      header: CWV_LABEL[metric],
      help: HELP[metric],
      width: "112px",
      align: "end",
      cell: (row) => <Rated metric={metric} p75={row.p75[metric] ?? null} />,
    }),
  ),
  {
    id: "period",
    header: "28 days to",
    width: "112px",
    align: "end",
    hideBelow: 560,
    cell: (row) => shortDay(row.periodEnd),
  },
];

export function CwvPanel({
  projectId,
  source,
  data,
}: {
  projectId: string;
  source: HubSource;
  data: QualityOverview;
}) {
  const [formFactor, setFormFactor] = useState<FormFactor>("ALL");
  const [metric, setMetric] = useState<CruxMetric>("lcp");

  const rows = useMemo(
    () => data.origin.filter((row) => row.formFactor === formFactor),
    [data.origin, formFactor],
  );
  const latestEnd = rows.reduce(
    (latest, row) => (row.periodEnd > latest ? row.periodEnd : latest),
    "",
  );
  const latest = rows.filter((row) => row.periodEnd === latestEnd);

  const points = useMemo((): ChartPoint[] => {
    const keys = sortBy(
      [...new Set(rows.map((row) => row.periodEnd))],
      (key) => key,
    );
    // The site's marks only: an app release says nothing about the site.
    const notes = notesByPoint(
      keys,
      data.annotations,
      7,
      (note) => note.scope === "web",
    );
    return keys.map((key) => ({
      key,
      label: `28 days to ${shortDay(key)}`,
      tick: shortDay(key),
      values: {
        p75:
          rows.find((row) => row.periodEnd === key && row.metric === metric)
            ?.p75 ?? null,
      },
      notes: notes.get(key),
    }));
  }, [rows, metric, data.annotations]);

  const hasData = data.origin.length > 0;
  const state = (
    <RunState
      projectId={projectId}
      source={source}
      icon={GaugeIcon}
      hasData={hasData}
    />
  );

  return (
    <Panel labelledBy="q-cwv">
      <PanelHead
        id="q-cwv"
        title="Core Web Vitals"
        actions={
          hasData ? (
            <Seg
              label="Devices"
              size="sm"
              value={formFactor}
              onChange={setFormFactor}
              options={FORM_FACTORS.map((option) => ({
                ...option,
                disabled: !data.origin.some(
                  (row) => row.formFactor === option.value,
                ),
              }))}
            />
          ) : null
        }
      />
      {hasData ? (
        <>
          <div className="o-ov-top pt-0">
            <dl className="o-metrics mt-0">
              {METRICS.map((name) => {
                const row = latest.find((entry) => entry.metric === name);
                return (
                  <div key={name} className="o-metric" title={HELP[name]}>
                    <dt>{CWV_LABEL[name]}</dt>
                    <dd>
                      {row?.p75 == null ? (
                        <span className="o-v o-nil">–</span>
                      ) : (
                        <>
                          <span className="o-v">
                            {formatCwv(name, row.p75)}
                          </span>
                          <span
                            className="o-band-word"
                            style={cssVars({
                              "--c": RATING_COLOR[cwvRating(name, row.p75)],
                            })}
                          >
                            {CWV_RATING_LABEL[cwvRating(name, row.p75)]}
                          </span>
                        </>
                      )}
                    </dd>
                  </div>
                );
              })}
            </dl>
            <p className="mt-3 text-xs text-(--o-ink-3)">
              75th percentile of real Chrome visits in the 28 days to{" "}
              {latestEnd ? shortDay(latestEnd) : "–"}.
            </p>
          </div>
          <div className="o-trend-wrap">
            <div className="o-sub-head">
              <span className="o-sub-title">Week by week</span>
              <Seg
                label="Metric"
                size="sm"
                value={metric}
                onChange={setMetric}
                options={CHART_METRICS.map((name) => ({
                  value: name,
                  label: CWV_LABEL[name],
                }))}
              />
            </div>
            <TimeSeriesChart
              points={points}
              series={[
                {
                  key: "p75",
                  color: "var(--chart-1)",
                  metric: {
                    name: `${CWV_LABEL[metric]} p75`,
                    format: (value) => formatCwv(metric, value),
                    integer: false,
                    minTop: CWV_THRESHOLDS[metric][0],
                  },
                },
              ]}
            />
          </div>
          {data.pages.length > 0 ? (
            <DataGrid
              label="Pages with their own Core Web Vitals"
              columns={PAGE_COLUMNS}
              rows={data.pages}
              getRowId={(row) => row.path}
            />
          ) : (
            <p className="o-res-foot">
              No single page has enough Chrome visitors for its own numbers yet;
              these cover the whole site.
            </p>
          )}
        </>
      ) : source.lastRun?.status === "ok" ? (
        <SectionMessage
          icon={GaugeIcon}
          divider
          title="No Chrome field data yet"
        >
          Chrome publishes Core Web Vitals only for sites with enough Chrome
          visitors over 28 days, and this site is not there yet. Seenly checks
          every day and fills this in once there is data.
        </SectionMessage>
      ) : (
        state
      )}
    </Panel>
  );
}
