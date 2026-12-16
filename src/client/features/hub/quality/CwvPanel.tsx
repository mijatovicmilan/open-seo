import { useMemo, useState } from "react";
import { GaugeIcon } from "@phosphor-icons/react";
import { sortBy } from "remeda";
import {
  cssVars,
  DataGrid,
  Panel,
  PanelHead,
  Seg,
  type GridColumn,
} from "@/client/components/optic";
import {
  CWV_LABEL,
  CWV_RATING_LABEL,
  cwvRating,
  formatCwv,
  type CruxMetric,
} from "@/types/schemas/hub-quality";
import type { HubSource } from "../hubQueries";
import { fmtDay } from "../viz/format";
import { SourceState } from "../viz/SourceState";
import { kindLabel, notesByPoint } from "./annotations";
import { CWV_HELP, CwvBullet, CwvTrend, RATING_COLOR } from "./CwvParts";
import type { QualityOverview } from "./qualityQueries";
import { RunState } from "./SourceStates";

// Seenly growth hub, area F (Quality): Core Web Vitals from the Chrome UX
// Report. For phones, desktops or both: each metric's latest 28 days as a
// bullet against Google's thresholds, the chosen metric week by week over
// the same bands with the site's marks, and the pages that have their own
// numbers.

type FormFactor = QualityOverview["origin"][number]["formFactor"];

const FORM_FACTORS: { value: FormFactor; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "PHONE", label: "Mobile" },
  { value: "DESKTOP", label: "Desktop" },
];
const CORE: readonly CruxMetric[] = ["lcp", "inp", "cls"];
const OTHER: readonly CruxMetric[] = ["fcp", "ttfb"];

function Rated({ metric, p75 }: { metric: CruxMetric; p75: number | null }) {
  if (p75 === null) return <span className="text-(--o-ink-3)">–</span>;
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
    width: "minmax(120px, 1fr)",
    cell: (row) => (
      <span className="truncate" title={row.path}>
        {row.path}
      </span>
    ),
  },
  ...CORE.map(
    (metric): GridColumn<PageRow> => ({
      id: metric,
      header: CWV_LABEL[metric],
      help: CWV_HELP[metric],
      width: "88px",
      hideBelow: metric === "cls" ? 440 : undefined,
      align: "end",
      cell: (row) => <Rated metric={metric} p75={row.p75[metric] ?? null} />,
    }),
  ),
  {
    id: "period",
    header: "28 days to",
    width: "104px",
    align: "end",
    hideBelow: 560,
    cell: (row) => fmtDay(row.periodEnd),
  },
];

export function CwvSection({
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
  const hasData = data.origin.length > 0;
  const shown = data.origin.some((row) => row.formFactor === formFactor)
    ? formFactor
    : "ALL";

  const rows = useMemo(
    () => data.origin.filter((row) => row.formFactor === shown),
    [data.origin, shown],
  );
  const latestEnd = rows.reduce(
    (latest, row) => (row.periodEnd > latest ? row.periodEnd : latest),
    "",
  );
  const latest = rows.filter((row) => row.periodEnd === latestEnd);

  const points = useMemo(() => {
    const keys = sortBy(
      [...new Set(rows.map((row) => row.periodEnd))],
      (k) => k,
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
      p75:
        rows.find((row) => row.periodEnd === key && row.metric === metric)
          ?.p75 ?? null,
      notes: (notes.get(key) ?? []).map(
        (note) => `${kindLabel(note)}: ${note.title}`,
      ),
    }));
  }, [rows, metric, data.annotations]);

  const head = (
    <div className="o-biz-bar">
      <h2 className="o-biz-bar-title">Core Web Vitals</h2>
      {hasData ? (
        <Seg
          label="Devices"
          size="sm"
          value={shown}
          onChange={setFormFactor}
          options={FORM_FACTORS.map((option) => ({
            ...option,
            disabled: !data.origin.some(
              (row) => row.formFactor === option.value,
            ),
          }))}
        />
      ) : null}
    </div>
  );

  if (!hasData) {
    return (
      <>
        {head}
        <Panel>
          {source.lastRun?.status === "ok" ? (
            <SourceState
              kind="tooLittleData"
              source="Chrome UX Report"
              title="Not enough Chrome visitors yet"
            >
              Chrome publishes field data once a site has enough visits over 28
              days; Seenly checks daily and fills this in then.
            </SourceState>
          ) : (
            <RunState
              projectId={projectId}
              source={source}
              icon={GaugeIcon}
              hasData={false}
            />
          )}
        </Panel>
      </>
    );
  }

  const bullet = (name: CruxMetric) => {
    const row = latest.find((entry) => entry.metric === name);
    return (
      <CwvBullet
        key={name}
        metric={name}
        p75={row?.p75 ?? null}
        good={row?.good ?? null}
      />
    );
  };
  return (
    <>
      {head}
      <Panel labelledBy="q-cwv">
        <h3 id="q-cwv" className="o-sr">
          Core Web Vitals
        </h3>
        <div className="o-cwv">
          <div className="o-cwv-bullets">
            {CORE.map(bullet)}
            <div className="o-cwv-other">{OTHER.map(bullet)}</div>
          </div>
          <div className="o-cwv-trend">
            <div className="o-cwv-trend-head">
              <span>Week by week</span>
              <Seg
                label="Metric"
                size="sm"
                value={metric}
                onChange={setMetric}
                options={CORE.map((name) => ({
                  value: name,
                  label: CWV_LABEL[name],
                }))}
              />
            </div>
            <CwvTrend metric={metric} points={points} />
          </div>
        </div>
        <p className="o-biz-foot o-cwv-note">
          75th percentile of real Chrome visits in the 28 days to{" "}
          {latestEnd ? fmtDay(latestEnd) : "–"}.
        </p>
      </Panel>
      {data.pages.length > 0 ? (
        <Panel labelledBy="q-cwv-pages">
          <PanelHead id="q-cwv-pages" title="Pages with their own numbers" />
          <DataGrid
            label="Pages with their own Core Web Vitals"
            columns={PAGE_COLUMNS}
            rows={data.pages}
            getRowId={(row) => row.path}
          />
        </Panel>
      ) : null}
    </>
  );
}
