import { useMemo, useState } from "react";
import { ArrowSquareOutIcon, BugIcon } from "@phosphor-icons/react";
import { safeHttpUrl } from "@/shared/safe-url";
import {
  cssVars,
  DataGrid,
  Pager,
  Panel,
  PanelHead,
  Seg,
  type GridColumn,
} from "@/client/components/optic";
import { QUALITY_DAYS } from "@/types/schemas/hub-quality";
import type { HubSource } from "../hubQueries";
import { KpiBoard } from "../viz/KpiBoard";
import { fmtCount, fmtDay } from "../viz/format";
import type { TrendPoint } from "../viz/TrendChart";
import {
  SCOPE_LABEL,
  type QualityIssue,
  type QualityOverview,
  type QualityScope,
} from "./qualityQueries";
import { RunState } from "./SourceStates";

// Seenly growth hub, area F (Quality): Sentry, for the site or, when its
// Sentry projects include one, for the backend API or the mobile app. Four
// numbers over two weeks; new issues per day stacked by level, with the
// scope's releases marked; then every issue seen in the two weeks.

const DAYS = QUALITY_DAYS;
const PAGE_SIZE = 10;

/** Sentry's levels, worst first, each with its colour. */
const LEVELS = [
  { key: "fatal", label: "Fatal", color: "var(--o-chart-8)" },
  { key: "error", label: "Error", color: "var(--o-chart-2)" },
  { key: "warning", label: "Warning", color: "var(--o-chart-4)" },
  { key: "info", label: "Info", color: "var(--o-chart-1)" },
] as const;
const levelOf = (issue: QualityIssue) =>
  LEVELS.find((level) => level.key === issue.level) ?? {
    key: "other",
    label: issue.level ?? "Other",
    color: "var(--o-chart-other)",
  };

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
    header: "Issue",
    width: "minmax(180px, 1fr)",
    cell: (issue) => (
      <span className="flex min-w-0 flex-col">
        <span className="truncate" title={issue.title}>
          {issue.title}
        </span>
        {issue.culprit || issue.path ? (
          <span className="truncate text-xs text-(--o-ink-3)">
            {issue.culprit ?? issue.path}
          </span>
        ) : null}
      </span>
    ),
  },
  {
    id: "level",
    header: "Level",
    width: "88px",
    hideBelow: 560,
    cell: (issue) => {
      const level = levelOf(issue);
      return (
        <span className="o-q-level" style={cssVars({ "--c": level.color })}>
          {level.label}
        </span>
      );
    },
  },
  {
    id: "users",
    header: "Users",
    width: "64px",
    align: "end",
    cell: (issue) => fmtCount(issue.users),
  },
  {
    id: "events",
    header: "Events",
    width: "72px",
    align: "end",
    hideBelow: 480,
    help: "Every event since Sentry first saw the issue.",
    cell: (issue) => fmtCount(issue.events),
  },
  {
    id: "firstSeen",
    header: "First seen",
    width: "96px",
    align: "end",
    hideBelow: 720,
    cell: (issue) => (
      <span title={issue.firstSeen}>
        {fmtDay(issue.firstSeen.slice(0, 10))}
      </span>
    ),
  },
  {
    id: "lastSeen",
    header: "Last seen",
    width: "104px",
    align: "end",
    hideBelow: 640,
    cell: (issue) => (
      <span title={issue.lastSeen}>{seenAgo(issue.lastSeen)}</span>
    ),
  },
];

export function ErrorsSection({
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
  const keys = useMemo(() => lastDays(DAYS), []);
  const from = keys[0] ?? "";
  const issues = useMemo(
    () => data.issues.filter((issue) => issue.scope === scope),
    [data.issues, scope],
  );
  const releases = useMemo(
    () =>
      data.annotations.filter(
        (note) =>
          note.source === "sentry" &&
          note.scope === scope &&
          note.kind === "release" &&
          note.date >= from,
      ),
    [data.annotations, scope, from],
  );

  const levels = LEVELS.filter((level) =>
    issues.some((issue) => levelOf(issue).key === level.key),
  );
  const points = useMemo(
    (): TrendPoint[] =>
      keys.map((date) => {
        const values: Record<string, number> = {};
        for (const level of LEVELS) values[level.key] = 0;
        for (const issue of issues) {
          if (issue.firstSeen.slice(0, 10) !== date) continue;
          const key = levelOf(issue).key;
          values[key] = (values[key] ?? 0) + 1;
        }
        return { date, values, partial: date === keys.at(-1) };
      }),
    [keys, issues],
  );

  const hasData =
    data.issues.length > 0 ||
    data.annotations.some((note) => note.source === "sentry");
  const head = (
    <div className="o-biz-bar">
      <h2 className="o-biz-bar-title">Errors</h2>
      {scopes.length > 1 ? (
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
      ) : null}
    </div>
  );
  if (!hasData && source.lastRun?.status !== "ok") {
    return (
      <>
        {head}
        <Panel>
          <RunState
            projectId={projectId}
            source={source}
            icon={BugIcon}
            hasData={false}
          />
        </Panel>
      </>
    );
  }

  const counts = data.newIssues[scope];
  const sum = (pick: (issue: QualityIssue) => number) =>
    issues.reduce((total, issue) => total + pick(issue), 0);
  const pageCount = Math.max(1, Math.ceil(issues.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const shown = issues.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const where = SCOPE_LABEL[scope].toLowerCase();

  return (
    <>
      {head}
      <KpiBoard
        label="Error numbers"
        compareText={`vs previous ${DAYS} days`}
        chartHeight={200}
        tiles={[
          {
            id: "new",
            label: "New issues",
            value: counts.current,
            info: `Issues Sentry first saw in the last ${DAYS} days. Fewer is better.`,
            delta: {
              current: counts.current,
              previous: counts.previous,
              better: "down",
              partial: data.newIssues.previousPartial,
            },
            trend: {
              points,
              series: levels.map((level) => ({
                key: level.key,
                label: level.label,
                color: level.color,
              })),
              stacked: true,
              better: "down",
              annotations: releases.map((note) => ({
                date: note.date,
                label: note.title,
              })),
              empty: `No new issues on the ${where} in ${DAYS} days.`,
            },
          },
          {
            id: "events",
            label: "Events",
            value: sum((issue) => issue.events),
            compareText: `issues seen in ${DAYS} days`,
            info: "Every event of the issues seen in the last two weeks, since Sentry first saw each one.",
          },
          {
            id: "users",
            label: "Users affected",
            value: sum((issue) => issue.users),
            compareText: "summed per issue",
            info: "People who hit each issue, added up over the issues; one person can count twice.",
          },
          {
            id: "releases",
            label: "Releases",
            value: releases.length,
            compareText: `last ${DAYS} days`,
            info: "Releases Sentry saw, marked on the chart as dashed lines.",
          },
        ]}
      />
      <Panel labelledBy="q-issues">
        <PanelHead
          id="q-issues"
          title="Issues"
          count={issues.length > 0 ? fmtCount(issues.length) : undefined}
        />
        {issues.length === 0 ? (
          <p className="o-biz-empty">
            Nothing from the {where}&rsquo;s Sentry projects in the last {DAYS}{" "}
            days.
          </p>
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
            {pageCount > 1 ? (
              <footer className="o-res-foot">
                <span className="o-tnum">
                  {fmtCount(issues.length)} issues seen in {DAYS} days
                </span>
                <Pager page={current} pageCount={pageCount} onPage={setPage} />
              </footer>
            ) : null}
          </>
        )}
      </Panel>
    </>
  );
}
