import { useMemo, useState } from "react";
import { ArrowSquareOutIcon, BugIcon } from "@phosphor-icons/react";
import { safeHttpUrl } from "@/shared/safe-url";
import {
  DataGrid,
  fmtCompact,
  fmtInt,
  Pager,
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
import type { HubSource } from "../hubQueries";
import { notesByPoint } from "./annotations";
import {
  SCOPE_LABEL,
  shortDay,
  type QualityIssue,
  type QualityOverview,
  type QualityScope,
} from "./qualityQueries";
import { QUALITY_DAYS } from "@/types/schemas/hub-quality";
import { RunState } from "./SourceStates";

// Seenly growth hub, area F (Quality): Sentry. New errors and errors that
// came back per day over two weeks, with releases and spikes marked, for
// the site or, when its Sentry projects include one, for the backend API or
// the mobile app; then the issues seen in the same two weeks.

const DAYS = QUALITY_DAYS;
const PAGE_SIZE = 10;

function lastDays(count: number): string[] {
  const today = new Date();
  return Array.from({ length: count }, (_, index) => {
    const day = new Date(today);
    day.setUTCDate(day.getUTCDate() - (count - 1 - index));
    return day.toISOString().slice(0, 10);
  });
}

function seenAgo(iso: string): string {
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}

const COLUMNS: GridColumn<QualityIssue>[] = [
  {
    id: "title",
    header: "Error",
    width: "minmax(180px, 1fr)",
    cell: (issue) => (
      <span className="flex min-w-0 flex-col">
        <span className="truncate" title={issue.title}>
          {issue.title}
        </span>
        {issue.culprit ? (
          <span className="truncate text-xs text-(--o-ink-3)">
            {issue.culprit}
          </span>
        ) : null}
      </span>
    ),
  },
  {
    id: "path",
    header: "Page",
    width: "minmax(100px, 200px)",
    hideBelow: 720,
    cell: (issue) =>
      issue.path ? (
        <span className="truncate" title={issue.path}>
          {issue.path}
        </span>
      ) : (
        <span className="text-(--o-ink-3)">–</span>
      ),
  },
  {
    id: "events",
    header: "Events",
    width: "80px",
    align: "end",
    help: "Every event since Sentry first saw the error.",
    cell: (issue) => fmtCompact(issue.events),
  },
  {
    id: "users",
    header: "Users",
    width: "72px",
    align: "end",
    hideBelow: 560,
    cell: (issue) => fmtCompact(issue.users),
  },
  {
    id: "lastSeen",
    header: "Last seen",
    width: "112px",
    align: "end",
    hideBelow: 480,
    cell: (issue) => (
      <span title={issue.lastSeen}>{seenAgo(issue.lastSeen)}</span>
    ),
  },
];

export function ErrorsPanel({
  projectId,
  source,
  data,
  scope,
  scopes,
  onScope,
}: {
  projectId: string;
  source: HubSource;
  data: QualityOverview;
  scope: QualityScope;
  /** The scopes to switch between: the switch shows with more than one. */
  scopes: QualityScope[];
  onScope: (scope: QualityScope) => void;
}) {
  const [page, setPage] = useState(1);
  const sentry = useMemo(
    () =>
      data.annotations.filter(
        (note) => note.source === "sentry" && note.scope === scope,
      ),
    [data.annotations, scope],
  );
  const issues = useMemo(
    () => data.issues.filter((issue) => issue.scope === scope),
    [data.issues, scope],
  );

  const keys = useMemo(() => lastDays(DAYS), []);
  const count = (kind: string) =>
    sentry.filter((note) => note.kind === kind && note.date >= (keys[0] ?? ""))
      .length;

  const points = useMemo((): ChartPoint[] => {
    const marks = notesByPoint(
      keys,
      sentry,
      1,
      (note) => note.kind === "release" || note.kind === "error_spike",
    );
    return keys.map((key) => ({
      key,
      label: shortDay(key),
      tick: shortDay(key),
      values: {
        fresh: sentry.filter(
          (note) => note.kind === "error_new" && note.date === key,
        ).length,
        back: sentry.filter(
          (note) => note.kind === "error_regression" && note.date === key,
        ).length,
      },
      notes: marks.get(key),
      partial: key === keys.at(-1),
      partialNote: "today so far",
    }));
  }, [keys, sentry]);

  const hasData =
    data.issues.length > 0 ||
    data.annotations.some((note) => note.source === "sentry");
  const pageCount = Math.max(1, Math.ceil(issues.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const shown = issues.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  if (!hasData && source.lastRun?.status !== "ok") {
    return (
      <Panel labelledBy="q-errors">
        <PanelHead id="q-errors" title="Errors" />
        <RunState
          projectId={projectId}
          source={source}
          icon={BugIcon}
          hasData={false}
        />
      </Panel>
    );
  }

  return (
    <Panel labelledBy="q-errors">
      <PanelHead
        id="q-errors"
        title="Errors"
        actions={
          scopes.length > 1 ? (
            <Seg
              size="sm"
              label="Errors of"
              value={scope}
              onChange={(next) => {
                setPage(1);
                onScope(next);
              }}
              options={scopes.map((value) => ({
                value,
                label: SCOPE_LABEL[value],
              }))}
            />
          ) : undefined
        }
      />
      <div className="o-ov-top pt-0">
        <dl className="o-metrics mt-0">
          {[
            { label: "New errors", value: count("error_new") },
            { label: "Came back", value: count("error_regression") },
            { label: "Releases", value: count("release") },
            { label: "Error spikes", value: count("error_spike") },
          ].map((metric) => (
            <div key={metric.label} className="o-metric">
              <dt>{metric.label}</dt>
              <dd>
                <span className="o-v">{fmtInt(metric.value)}</span>
                <span className="o-u">{DAYS} days</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="o-trend-wrap">
        <TimeSeriesChart
          kind="bar"
          height={180}
          points={points}
          series={[
            {
              key: "fresh",
              color: "var(--chart-1)",
              metric: {
                name: "New errors",
                format: fmtInt,
                integer: true,
                minTop: 4,
              },
            },
            {
              key: "back",
              color: "var(--chart-3)",
              metric: {
                name: "Came back",
                format: fmtInt,
                integer: true,
                minTop: 4,
              },
            },
          ]}
        />
      </div>
      {issues.length === 0 ? (
        <SectionMessage
          icon={BugIcon}
          tone="ok"
          divider
          title={`No errors in the last ${DAYS} days`}
        >
          {scope === "app"
            ? "Nothing from the mobile app's Sentry projects."
            : scope === "api"
              ? "Nothing from the API's Sentry projects."
              : "Nothing from this site's Sentry projects."}
        </SectionMessage>
      ) : (
        <>
          <DataGrid
            label="Sentry issues"
            columns={COLUMNS}
            rows={shown}
            getRowId={(issue) => issue.issueId}
            actionsVisible
            actionsWidth="48px"
            rowActions={(issue) => {
              const permalink = safeHttpUrl(issue.permalink);
              return permalink ? (
                <a
                  href={permalink}
                  target="_blank"
                  rel="noreferrer"
                  className="o-btn o-btn-quiet o-sm o-icon-btn"
                  aria-label={`Open ${issue.title} in Sentry`}
                >
                  <ArrowSquareOutIcon aria-hidden />
                </a>
              ) : null;
            }}
          />
          <footer className="o-res-foot">
            <span className="o-tnum">
              {fmtInt(issues.length)} {issues.length === 1 ? "error" : "errors"}{" "}
              seen in {DAYS} days
            </span>
            <Pager page={current} pageCount={pageCount} onPage={setPage} />
          </footer>
        </>
      )}
    </Panel>
  );
}
