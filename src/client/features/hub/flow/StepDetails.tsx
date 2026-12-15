import { Link } from "@tanstack/react-router";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  PlugsIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import {
  btnClass,
  cssVars,
  DataGrid,
  fmtInt,
  Panel,
  PanelHead,
  SectionMessage,
  type GridColumn,
} from "@/client/components/optic";
import { formatRelativeTime } from "@/client/lib/relative-time";
import type { FlowStepId } from "@/types/schemas/hub-flow";
import { shortDay } from "../discovery/discoveryQueries";
import { needHref } from "../hubQueries";
import { formatMoney } from "../revenue/revenueSummary";
import type { Flow, FlowStep } from "./flowQueries";
import { changeOf, pct, type ViewStep } from "./flowView";

// Seenly growth hub, Flow (fork feature, see FORK-CHANGES.md): the open
// step's details under the funnel: every number behind it against the
// range before, the days each source counted, its sources with their
// freshness, and its notes (fallbacks, partial ranges, what is left out).

type Metric = FlowStep["metrics"][number];

export const STEP_DETAILS_ID = "hub-flow-step";
type RangeKey = keyof Flow["ranges"]["current"];

const nil = <span className="o-nil">–</span>;

function formatValue(metric: Metric, value: number | null) {
  if (value === null) return nil;
  if (metric.format === "share") return pct(value);
  if (metric.format === "money" && metric.currency) {
    return formatMoney(value, metric.currency);
  }
  return fmtInt(value);
}

const COLUMNS: GridColumn<Metric>[] = [
  {
    id: "label",
    header: "Number",
    width: "minmax(160px, 1fr)",
    cell: (metric) => <span className="truncate">{metric.label}</span>,
  },
  {
    id: "value",
    header: "This range",
    width: "112px",
    align: "end",
    cell: (metric) => (
      <span className="o-tnum text-(--o-ink)">
        {formatValue(metric, metric.value)}
      </span>
    ),
  },
  {
    id: "previous",
    header: "Before",
    width: "96px",
    align: "end",
    hideBelow: 420,
    cell: (metric) => (
      <span className="o-tnum">{formatValue(metric, metric.previous)}</span>
    ),
  },
  {
    id: "change",
    header: "Change",
    width: "80px",
    align: "end",
    help: "Against the range before: a difference under 20, a percentage above.",
    cell: (metric) => {
      if (metric.format === "share") return nil;
      const change = changeOf(metric.value, metric.previous);
      if (!change || change.direction === "flat") return nil;
      // A plain difference of minor units would read as money.
      if (metric.format === "money" && !change.text.endsWith("%")) return nil;
      return (
        <span className="o-flow-delta" data-tone="flat">
          {change.direction === "up" ? (
            <ArrowUpIcon aria-hidden />
          ) : (
            <ArrowDownIcon aria-hidden />
          )}
          <span className="o-sr">
            {change.direction === "up" ? "Up" : "Down"}
          </span>
          {change.text}
        </span>
      );
    },
  },
];

const RANGES: Record<FlowStepId, [string, RangeKey][]> = {
  found: [["Crawler logs, UTC", "crawls"]],
  indexed: [],
  shown: [
    ["Search Console", "google"],
    ["Bing", "bing"],
    ["Google AI search", "ai"],
  ],
  visited: [["Visits", "visits"]],
  clicked: [["Visits", "visits"]],
  signed_up: [["Visits", "visits"]],
  store: [["UTC", "crawls"]],
  paying: [["UTC", "crawls"]],
};

function daysCounted(flow: Flow, id: FlowStepId): string[] {
  return RANGES[id].flatMap(([label, key]) => {
    const range = flow.ranges.current[key];
    if (!range) return [];
    const zone = key === "visits" ? `, ${flow.ranges.timeZone}` : "";
    return [
      `${label}${zone}: ${shortDay(range.start)} – ${shortDay(range.end)}`,
    ];
  });
}

const SOURCE_COLOR = (source: FlowStep["sources"][number]) =>
  !source.connected
    ? "var(--o-ink-3)"
    : source.failing
      ? "var(--o-bad)"
      : source.lastSuccessAt
        ? "var(--o-good)"
        : "var(--o-warn)";

function Facts({ step, flow }: { step: ViewStep; flow: Flow }) {
  const days =
    step.id === "indexed" ? ["Today's state"] : daysCounted(flow, step.id);
  return (
    <div className="o-flow-facts">
      <section>
        <h3 className="o-sub-title">Sources</h3>
        <ul>
          {step.sources.map((source) => (
            <li key={source.id}>
              <i
                className="o-dot"
                style={cssVars({ "--c": SOURCE_COLOR(source) })}
              />
              <span>
                <span className="text-(--o-ink)">{source.label}</span>{" "}
                {!source.connected
                  ? "not connected"
                  : source.lastSuccessAt
                    ? `synced ${formatRelativeTime(source.lastSuccessAt)}`
                    : "not synced yet"}
                {source.failing ? ", last run failed" : ""}
                {source.dataThrough
                  ? `, data through ${shortDay(source.dataThrough)}`
                  : ""}
              </span>
            </li>
          ))}
        </ul>
      </section>
      {days.length > 0 ? (
        <section>
          <h3 className="o-sub-title">Days counted</h3>
          <ul>
            {days.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
      ) : null}
      {step.notes.length > 0 ? (
        <section>
          <h3 className="o-sub-title">Notes</h3>
          <ul>
            {step.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

export function StepDetails({
  projectId,
  flow,
  step,
  index,
}: {
  projectId: string;
  /** undefined while the first answer loads. */
  flow: Flow | undefined;
  step: ViewStep | undefined;
  index: number;
}) {
  if (!flow || !step) {
    return (
      <Panel>
        <PanelHead
          title={<span className="o-ghost" style={{ width: 160 }} />}
        />
        <DataGrid
          label="Step numbers"
          columns={COLUMNS}
          rows={[]}
          getRowId={(metric) => metric.key}
          loading={4}
        />
      </Panel>
    );
  }
  const { empty } = step;
  return (
    <Panel labelledBy={STEP_DETAILS_ID}>
      <PanelHead
        id={STEP_DETAILS_ID}
        title={`${index + 1}. ${step.label}`}
        count={step.split ? null : "all channels"}
      />
      {empty ? (
        <SectionMessage
          divider
          compact
          icon={empty.href ? PlugsIcon : WarningCircleIcon}
          title={empty.reason}
          actions={
            empty.href ? (
              <Link
                to={needHref(projectId, empty.href)}
                className={btnClass("secondary", "sm")}
              >
                {empty.fix}
              </Link>
            ) : null
          }
        >
          {empty.href ? null : empty.fix}
        </SectionMessage>
      ) : step.metrics.length > 0 ? (
        <DataGrid
          label={`${step.label} numbers`}
          columns={COLUMNS}
          rows={step.metrics}
          getRowId={(metric) => metric.key}
        />
      ) : null}
      <Facts step={step} flow={flow} />
    </Panel>
  );
}
