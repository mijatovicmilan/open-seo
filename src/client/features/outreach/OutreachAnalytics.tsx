/* eslint-disable max-lines -- the outreach results: numbers, activity, funnel and breakdown (fork feature) */
import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  ArrowClockwiseIcon,
  PaperPlaneTiltIcon,
  UsersThreeIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import { cn } from "cn";
import {
  Btn,
  btnClass,
  DataGrid,
  Panel,
  PanelHead,
  SectionMessage,
  Seg,
  Spinner,
  type GridColumn,
} from "@/client/components/optic";
import {
  formatNumber,
  outreachQueryKey,
} from "@/client/features/outreach/outreachUi";
import { ActivityChart } from "@/client/features/outreach/OutreachActivityChart";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { getOutreachAnalytics } from "@/serverFunctions/outreach";
import type {
  OutreachAnalytics as Analytics,
  OutreachBreakdownRow,
} from "@/shared/outreach";

// Fork feature (FORK-CHANGES.md): what outreach brought in, on the Outreach
// page and (compact) on the dashboard.

const DAYS = [7, 28, 90] as const;
type Days = (typeof DAYS)[number];

const PERIODS: Array<{ value: `${Days}`; label: string }> = [
  { value: "7", label: "7 days" },
  { value: "28", label: "28 days" },
  { value: "90", label: "90 days" },
];

export function OutreachAnalytics({
  projectId,
  compact = false,
}: {
  projectId: string;
  /** The dashboard card: the numbers and the weekly bars, 28 days. */
  compact?: boolean;
}) {
  const [days, setDays] = useState<Days>(28);
  const query = useQuery({
    // Under the snapshot's key, so every outreach change refreshes it.
    queryKey: [...outreachQueryKey(projectId), "analytics", days],
    queryFn: () => getOutreachAnalytics({ data: { projectId, days } }),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });

  if (query.isPending) {
    return (
      <Panel>
        <div className="o-load-line" role="status">
          <Spinner />
          Loading outreach results…
        </div>
      </Panel>
    );
  }
  if (query.isError) {
    return (
      <Panel>
        <SectionMessage
          icon={WarningIcon}
          tone="bad"
          title="Couldn't load outreach results"
          compact={compact}
          actions={
            <Btn
              size="sm"
              pending={query.isFetching}
              icon={<ArrowClockwiseIcon aria-hidden />}
              onClick={() => void query.refetch()}
            >
              Try again
            </Btn>
          }
        >
          {getStandardErrorMessage(query.error, "Failed to load outreach")}
        </SectionMessage>
      </Panel>
    );
  }
  const analytics = query.data;

  if (compact) {
    return (
      <Panel>
        <PanelHead
          title="Outreach"
          actions={
            <Link
              to="/p/$projectId/outreach"
              params={{ projectId }}
              className={btnClass("quiet", "sm")}
            >
              Open outreach
            </Link>
          }
        >
          <span className="o-hint">
            Last {analytics.days} days vs the {analytics.days} before
          </span>
        </PanelHead>
        <Numbers analytics={analytics} />
        {/* A SectionMessage brings its own padding: straight in the panel. */}
        {analytics.everSent ? (
          <div className="px-5 pb-5">
            <ActivityChart buckets={analytics.perWeek} view="week" />
          </div>
        ) : (
          <NothingSent />
        )}
      </Panel>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <p className="text-(--o-ink-2)">
          Last {analytics.days} days compared with the {analytics.days} before ·{" "}
          {analytics.timeZoneLabel}
        </p>
        <Seg
          label="Period"
          options={PERIODS}
          value={`${days}`}
          onChange={(value) => {
            const next = DAYS.find((d) => `${d}` === value);
            if (next) setDays(next);
          }}
        />
      </div>
      <Panel>
        <Numbers analytics={analytics} />
      </Panel>
      <div className="grid gap-(--o-gap) xl:grid-cols-[3fr_2fr]">
        <ActivityPanel analytics={analytics} />
        <Funnel funnel={analytics.funnel} />
      </div>
      <Results analytics={analytics} />
    </>
  );
}

function NothingSent() {
  return (
    <SectionMessage
      icon={PaperPlaneTiltIcon}
      title="No outreach emails sent yet"
      compact
    />
  );
}

function rate(value: number | null) {
  return value === null ? "—" : `${Math.round(value * 100)}%`;
}

function Numbers({ analytics }: { analytics: Analytics }) {
  const { current, previous, days } = analytics;
  const replyHint =
    analytics.medianReplyHours === null
      ? `${current.replies} ${current.replies === 1 ? "reply" : "replies"}`
      : `${current.replies} ${current.replies === 1 ? "reply" : "replies"} · median ${
          analytics.medianReplyHours < 48
            ? `${Math.round(analytics.medianReplyHours)} h`
            : `${Math.round(analytics.medianReplyHours / 24)} d`
        }`;
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4">
      <Stat
        label="Emails sent"
        value={formatNumber(current.sent)}
        hint={`${current.firstEmails} first · ${current.followUps} follow-ups`}
        change={current.sent - previous.sent}
        days={days}
      />
      <Stat
        label="Reply rate"
        title={`Of the ${current.contacted} prospects first emailed in these ${days} days, the share that answered`}
        value={rate(current.replyRate)}
        hint={replyHint}
        change={
          current.replyRate !== null && previous.replyRate !== null
            ? Math.round((current.replyRate - previous.replyRate) * 100)
            : null
        }
        unit=" pts"
        days={days}
      />
      <Stat
        label="Links won"
        title="Links found on their page for the first time in these days"
        value={formatNumber(current.linksWon)}
        hint={`${analytics.funnel.linked} in total`}
        change={current.linksWon - previous.linksWon}
        days={days}
      />
      <Stat
        label="Links still live"
        title="Won links the last check still found"
        value={`${analytics.linksLive} of ${analytics.funnel.linked}`}
        hint={analytics.linksLost ? `${analytics.linksLost} lost` : "None lost"}
      />
    </div>
  );
}

function Stat({
  label,
  title,
  value,
  hint,
  change,
  unit = "",
  days,
}: {
  label: string;
  title?: string;
  value: string;
  hint: string;
  change?: number | null;
  unit?: string;
  days?: number;
}) {
  return (
    <div className="min-w-0 px-5 py-4" title={title}>
      <div className="truncate text-xs text-(--o-ink-2)">{label}</div>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="text-2xl leading-8 font-semibold tracking-[-0.02em] tabular-nums">
          {value}
        </span>
        {change !== undefined && change !== null && days ? (
          <span
            className={cn(
              "text-xs tabular-nums",
              change > 0
                ? "text-(--o-good)"
                : change < 0
                  ? "text-(--o-bad)"
                  : "text-(--o-ink-3)",
            )}
            title={`Compared with the ${days} days before`}
          >
            {change > 0 ? "+" : ""}
            {change}
            {unit}
          </span>
        ) : null}
      </div>
      <div className="truncate text-xs text-(--o-ink-3)">{hint}</div>
    </div>
  );
}

function ActivityPanel({ analytics }: { analytics: Analytics }) {
  const [view, setView] = useState<"day" | "week">("week");
  return (
    <Panel className="min-w-0">
      <PanelHead
        title="Sent and replies"
        actions={
          <Seg
            label="Granularity"
            size="sm"
            options={[
              { value: "day", label: "Days" },
              { value: "week", label: "Weeks" },
            ]}
            value={view}
            onChange={setView}
          />
        }
      >
        <span className="o-hint">
          {view === "day"
            ? `Last 14 days · ${analytics.timeZoneLabel}`
            : "Last 12 weeks, Monday first"}
        </span>
      </PanelHead>
      <div className="px-5 pb-5">
        {analytics.everSent ? (
          <ActivityChart
            buckets={view === "day" ? analytics.perDay : analytics.perWeek}
            view={view}
          />
        ) : (
          <NothingSent />
        )}
      </div>
    </Panel>
  );
}

function Funnel({ funnel }: { funnel: Analytics["funnel"] }) {
  const steps = [
    { label: "Prospects", value: funnel.prospects },
    { label: "Contacted", value: funnel.contacted },
    { label: "Replied", value: funnel.replied },
    { label: "Linked", value: funnel.linked },
  ];
  const base = Math.max(1, funnel.prospects);
  return (
    <Panel className="min-w-0">
      <PanelHead title="Funnel">
        <span className="o-hint">Every prospect, all time</span>
      </PanelHead>
      {funnel.prospects === 0 ? (
        <SectionMessage
          icon={UsersThreeIcon}
          title="No prospects yet"
          compact
          divider
        />
      ) : (
        <div className="space-y-2.5 px-5 pb-5">
          {steps.map((step, index) => (
            <div key={step.label} className="flex items-center gap-3">
              <span className="w-20 shrink-0 text-(--o-ink-2)">
                {step.label}
              </span>
              <div className="h-4 min-w-0 flex-1 rounded-(--o-r-xs) bg-(--o-fill)">
                <div
                  className="h-4 rounded-(--o-r-xs)"
                  style={{
                    width: `${Math.max(step.value ? 2 : 0, (step.value / base) * 100)}%`,
                    background: `color-mix(in oklab, var(--chart-3) ${40 + index * 20}%, transparent)`,
                  }}
                />
              </div>
              <span className="w-10 shrink-0 text-right tabular-nums">
                {formatNumber(step.value)}
              </span>
            </div>
          ))}
          <p className="pt-1 text-xs text-(--o-ink-3)">
            Dropped {funnel.dropped} · declined {funnel.declined} · no reply{" "}
            {funnel.noReply}
          </p>
        </div>
      )}
    </Panel>
  );
}

const RESULT_VIEWS = [
  { value: "angle", label: "Angle" },
  { value: "band", label: "Score band" },
  { value: "page", label: "Our page" },
] as const;

const count = (
  id: "prospects" | "sent" | "replied" | "linked",
  header: string,
  help?: string,
): GridColumn<OutreachBreakdownRow> => ({
  id,
  header,
  help,
  width: "80px",
  align: "end",
  cell: (row) => row[id],
});

const resultColumns = (label: string): GridColumn<OutreachBreakdownRow>[] => [
  {
    id: "label",
    header: label,
    width: "minmax(140px, 1fr)",
    cell: (row) => <span title={row.label}>{row.label}</span>,
  },
  count("prospects", "Total", "Prospects"),
  count("sent", "Sent"),
  count("replied", "Replied"),
  {
    id: "rate",
    header: "Reply rate",
    width: "96px",
    align: "end",
    cell: (row) =>
      row.sent ? `${Math.round((row.replied / row.sent) * 100)}%` : "—",
  },
  count("linked", "Linked"),
];

function Results({ analytics }: { analytics: Analytics }) {
  const [view, setView] =
    useState<(typeof RESULT_VIEWS)[number]["value"]>("angle");
  const rows: OutreachBreakdownRow[] =
    view === "angle"
      ? analytics.byAngle
      : view === "band"
        ? analytics.byBand
        : analytics.byOurPage;
  const label = RESULT_VIEWS.find((item) => item.value === view)?.label ?? "";
  return (
    <Panel>
      <PanelHead
        title="What works"
        actions={
          <Seg
            label="Break down by"
            size="sm"
            options={[...RESULT_VIEWS]}
            value={view}
            onChange={setView}
          />
        }
      >
        <span className="o-hint">
          All time, without dropped prospects. Reply rate is replies per
          prospect emailed.
        </span>
      </PanelHead>
      {rows.length === 0 ? (
        <SectionMessage
          icon={UsersThreeIcon}
          title="No prospects yet"
          compact
          divider
        />
      ) : (
        <DataGrid
          label={`What works, by ${label.toLowerCase()}`}
          columns={resultColumns(label)}
          rows={rows}
          getRowId={(row) => row.label}
        />
      )}
    </Panel>
  );
}
