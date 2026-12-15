import { useMemo } from "react";
import { CheckCircleIcon } from "@phosphor-icons/react";
import {
  fmtInt,
  Panel,
  PanelHead,
  SectionMessage,
} from "@/client/components/optic";
import {
  TimeSeriesChart,
  type ChartMetric,
  type ChartPoint,
} from "@/client/features/charts/TimeSeriesChart";
import { shortDate, type IndexOverview } from "./indexQueries";

// Seenly growth hub, Index (fork feature, see FORK-CHANGES.md): the Index
// screen's opening numbers, Google's AI search over time, and why pages
// that should rank are not indexed, each with its fix.

function Metric({
  label,
  value,
  unit,
  help,
}: {
  label: string;
  value: string;
  unit?: string;
  help: string;
}) {
  return (
    <div className="o-metric" title={help}>
      <dt>{label}</dt>
      <dd>
        <span className="o-v">{value}</span>
        {unit ? <span className="o-u">{unit}</span> : null}
      </dd>
    </div>
  );
}

export function IndexSummaryPanel({
  overview,
  bingConnected,
  aiConnected,
  inspectionConnected,
}: {
  overview: IndexOverview;
  bingConnected: boolean;
  aiConnected: boolean;
  inspectionConnected: boolean;
}) {
  const { summary, ai, inspection } = overview;
  const shouldRank = summary.pages - summary.notMeantToRank;
  const checked = shouldRank - summary.notInspected;
  return (
    <Panel>
      <PanelHead title="Index" />
      <div className="px-5 pb-5">
        <dl className="o-metrics mt-0!">
          {inspectionConnected ? (
            <>
              <Metric
                label="Indexed on Google"
                value={fmtInt(summary.indexed)}
                unit={`of ${fmtInt(checked)} checked`}
                help="Pages URL Inspection calls indexed, of the pages that should rank and have been checked."
              />
              <Metric
                label="Not indexed"
                value={fmtInt(summary.notIndexed)}
                unit="should rank"
                help="Pages meant to rank that Google has not indexed. The reasons and fixes are below."
              />
            </>
          ) : null}
          {bingConnected ? (
            <Metric
              label="Proven on Bing"
              value={fmtInt(summary.bingIndexed)}
              unit={`${fmtInt(summary.bingCrawled)} crawled only`}
              help="Pages Bing showed in results in the last 90 days; crawled only: Bing fetched them but never showed them."
            />
          ) : null}
          {aiConnected ? (
            <Metric
              label="Google AI impressions"
              value={fmtInt(ai.impressions)}
              unit={`${fmtInt(ai.clicks)} clicks · ${ai.days} days`}
              help="Impressions and clicks in AI Overviews, AI Mode and Discover's AI features, from Search Console."
            />
          ) : null}
        </dl>
        {inspectionConnected ? (
          <p className="mt-3 text-xs leading-[18px] text-(--o-ink-2)">
            {summary.notInspected > 0
              ? `${fmtInt(summary.notInspected)} pages still to check. `
              : ""}
            URL Inspection checked {fmtInt(inspection.usedLast24h)} pages in the
            last 24 hours (the hub keeps to {fmtInt(inspection.dailyBudget)} a
            day)
            {inspection.nextDueAt && inspection.due === 0
              ? `; next check ${shortDate(inspection.nextDueAt)}.`
              : "."}
          </p>
        ) : null}
      </div>
    </Panel>
  );
}

const IMPRESSIONS: ChartMetric = {
  name: "AI impressions",
  format: fmtInt,
  integer: true,
  minTop: 10,
};
const CLICKS: ChartMetric = {
  name: "AI clicks",
  format: fmtInt,
  integer: true,
  minTop: 5,
};

export function AiSearchPanel({ overview }: { overview: IndexOverview }) {
  const { ai } = overview;
  const points = useMemo<ChartPoint[]>(
    () =>
      ai.daily.map((day) => {
        const label = shortDate(day.date) ?? day.date;
        return {
          key: day.date,
          label,
          tick: label,
          values: { impressions: day.impressions, clicks: day.clicks },
        };
      }),
    [ai.daily],
  );
  const surfaces = ai.surfaces
    .filter((row) => row.impressions > 0)
    .map(
      (row) =>
        `${row.searchType === "webMultimodal" ? "multimodal" : row.searchType} ${fmtInt(row.impressions)}`,
    );
  return (
    <Panel>
      <PanelHead title="Google AI search" count={`${points.length} days`} />
      <p className="-mt-1 px-5 pb-3.5 text-xs leading-[18px] text-(--o-ink-2)">
        Impressions and clicks in AI Overviews, AI Mode and Discover, from
        Search Console&apos;s generative AI report.
        {surfaces.length > 0
          ? ` Last ${ai.days} days by surface: ${surfaces.join(", ")}.`
          : ""}
      </p>
      {points.some((point) => (point.values.impressions ?? 0) > 0) ? (
        <div className="px-5 pb-5">
          <TimeSeriesChart
            points={points}
            height={200}
            series={[
              {
                key: "impressions",
                metric: IMPRESSIONS,
                color: "var(--chart-2)",
              },
              { key: "clicks", metric: CLICKS, color: "var(--chart-1)" },
            ]}
          />
        </div>
      ) : (
        <SectionMessage
          compact
          divider
          title={
            points.length === 0
              ? "Search Console's AI numbers arrive with the first daily sync."
              : "No AI search impressions in the last 90 days."
          }
        />
      )}
    </Panel>
  );
}

export function NotIndexedReasonsPanel({
  overview,
}: {
  overview: IndexOverview;
}) {
  const { reasons } = overview;
  if (reasons.length === 0) {
    if (overview.summary.indexed === 0) return null;
    return (
      <Panel>
        <SectionMessage
          compact
          icon={CheckCircleIcon}
          tone="ok"
          title="Every checked page that should rank is indexed"
        >
          Pages not meant to rank (noindex, redirects, utility pages) are set
          apart and not counted.
        </SectionMessage>
      </Panel>
    );
  }
  return (
    <Panel>
      <PanelHead
        title="Why pages are not indexed"
        count={fmtInt(reasons.reduce((sum, reason) => sum + reason.count, 0))}
      />
      <ul className="border-t border-(--o-line)">
        {reasons.map((reason) => (
          <li
            key={reason.key}
            className="border-b border-(--o-line) px-5 py-3 last:border-b-0"
          >
            <div className="flex items-baseline gap-2">
              <b className="font-medium text-(--o-ink)">{reason.label}</b>
              <span className="o-tnum text-(--o-ink-3)">
                {fmtInt(reason.count)} {reason.count === 1 ? "page" : "pages"}
              </span>
            </div>
            <p className="mt-1 text-[13px] leading-5 text-(--o-ink-2)">
              {reason.fix}
            </p>
            <p
              className="mt-1 truncate text-xs leading-[18px] text-(--o-ink-3)"
              title={reason.examples.join(", ")}
            >
              {reason.examples.join(", ")}
              {reason.count > reason.examples.length
                ? ` and ${fmtInt(reason.count - reason.examples.length)} more`
                : ""}
            </p>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
