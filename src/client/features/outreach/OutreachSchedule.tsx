/* eslint-disable max-lines -- the schedule strip, the Scheduled tab and its rows (fork feature) */
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowClockwiseIcon,
  CalendarBlankIcon,
  CalendarDotsIcon,
  ClockIcon,
  PauseIcon,
  PlayIcon,
  PaperPlaneTiltIcon,
  ArrowCounterClockwiseIcon,
  WarningIcon,
  XIcon,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import {
  Btn,
  btnClass,
  Panel,
  PanelHead,
  SectionMessage,
  Spinner,
} from "@/client/components/optic";
import { ChoiceMenu } from "@/client/features/charts/ChoiceMenu";
import { Note } from "@/client/features/settings/optic/layout";
import {
  Dot,
  Favicon,
  outreachQueryKey,
  ProspectName,
  RowList,
} from "@/client/features/outreach/outreachUi";
import {
  ago,
  bothTimes,
  clock,
  dateKey,
  dayLabel,
  ownZone,
  zoneCity,
} from "@/client/features/outreach/scheduleTime";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import {
  getOutreachSchedule,
  rescheduleOutreach,
  setOutreachPaused,
  setOutreachQueued,
} from "@/serverFunctions/outreach";
import type {
  OutreachScheduleItem,
  OutreachScheduleView,
} from "@/shared/outreach";

// Scheduled sending in the outreach screen (fork feature): the strip on the
// overview, and the Scheduled tab. Every time is shown twice: the owner's own
// (the browser's zone) and the recipients' (the schedule's zone).

type Result<T> = { ok: true; value: T } | { ok: false; message: string };

// Under the snapshot's key, so every outreach change re-reads the schedule.
export const outreachScheduleKey = (projectId: string) =>
  ["outreach", projectId, "schedule"] as const;

function useOutreachSchedule(projectId: string) {
  return useQuery({
    queryKey: outreachScheduleKey(projectId),
    queryFn: () => getOutreachSchedule({ data: { projectId } }),
    refetchInterval: 60_000,
  });
}

function useScheduleAction<Vars>(
  projectId: string,
  run: (vars: Vars) => Promise<Result<OutreachScheduleView>>,
  success?: string,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: (result) => {
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      queryClient.setQueryData(outreachScheduleKey(projectId), result.value);
      void queryClient.invalidateQueries({
        queryKey: outreachQueryKey(projectId),
      });
      if (success) toast.success(success);
    },
    onError: () => toast.error("Something went wrong. Nothing was changed."),
  });
}

/** Pause, or resume after a second click (resuming starts real sends). */
function PauseButton({
  projectId,
  view,
}: {
  projectId: string;
  view: OutreachScheduleView;
}) {
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    if (!confirming) return;
    const timer = window.setTimeout(() => setConfirming(false), 5000);
    return () => window.clearTimeout(timer);
  }, [confirming]);
  const action = useScheduleAction(projectId, (paused: boolean) =>
    setOutreachPaused({ data: { projectId, paused } }),
  );
  if (!view.paused) {
    return (
      <Btn
        size="sm"
        pending={action.isPending}
        icon={<PauseIcon aria-hidden />}
        onClick={() => action.mutate(true)}
      >
        Pause sending
      </Btn>
    );
  }
  return (
    <Btn
      variant={confirming ? "primary" : "secondary"}
      size="sm"
      pending={action.isPending}
      icon={<PlayIcon aria-hidden />}
      title="Approved emails in the queue go out at their times."
      onClick={() => {
        if (!confirming) {
          setConfirming(true);
          return;
        }
        setConfirming(false);
        action.mutate(false);
      }}
    >
      {confirming
        ? `Confirm: send ${view.queue.length} queued`
        : "Resume sending"}
    </Btn>
  );
}

function StatusDot({ view }: { view: OutreachScheduleView }) {
  return <Dot tone={view.paused ? "off" : view.stale ? "warn" : "good"} />;
}

function statusText(view: OutreachScheduleView) {
  if (view.paused) return "Sending paused";
  if (view.stale) return "Sending on, but the scheduler is late";
  return "Sending on";
}

function StaleWarning({ view }: { view: OutreachScheduleView }) {
  if (!view.stale) return null;
  return (
    <Note tone="warn">
      The scheduler last ran {ago(view.checkedAt)}. Nothing goes out until it
      runs again: is the Mac awake and Docker running?
    </Note>
  );
}

/** The overview's one-line summary: the next send and the switch. */
export function ScheduleStrip({
  projectId,
  onOpen,
}: {
  projectId: string;
  onOpen: () => void;
}) {
  const query = useOutreachSchedule(projectId);
  const view = query.data;
  if (!view) return null;
  return (
    <Panel className="space-y-3 px-5 py-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          className="flex min-w-0 items-start gap-3 rounded-(--o-r-sm) text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--o-focus)"
          onClick={onOpen}
        >
          <CalendarDotsIcon
            aria-hidden
            className="mt-0.5 size-4 shrink-0 text-(--o-ink-3)"
          />
          <span className="min-w-0">
            {view.nextSend ? (
              <>
                <span className="text-(--o-ink-2)">Next send </span>
                <span className="font-medium">
                  {bothTimes(view.nextSend.at, view.timeZone)}
                </span>
                <span className="text-(--o-ink-2)">
                  {" "}
                  · {view.nextSend.count}{" "}
                  {view.nextSend.count === 1 ? "email" : "emails"}
                </span>
              </>
            ) : (
              <span className="text-(--o-ink-2)">
                Nothing scheduled. Approved emails join the queue by themselves.
              </span>
            )}
            <span className="mt-0.5 flex items-center gap-1.5 text-xs text-(--o-ink-2)">
              <StatusDot view={view} />
              {statusText(view)}
              {view.queue.length ? ` · ${view.queue.length} in the queue` : ""}
            </span>
          </span>
        </button>
        <span className="shrink-0 self-start sm:self-auto">
          <PauseButton projectId={projectId} view={view} />
        </span>
      </div>
      <StaleWarning view={view} />
    </Panel>
  );
}

function ScheduleRow({
  projectId,
  item,
  view,
  favicon,
  onProspect,
}: {
  projectId: string;
  item: OutreachScheduleItem;
  view: OutreachScheduleView;
  favicon: string | undefined;
  onProspect: (number: number) => void;
}) {
  const own = ownZone();
  const move = useScheduleAction(
    projectId,
    (date: string) =>
      rescheduleOutreach({ data: { projectId, number: item.number, date } }),
    `#${item.number} moved`,
  );
  const remove = useScheduleAction(
    projectId,
    () =>
      setOutreachQueued({
        data: { projectId, number: item.number, queued: false },
      }),
    `#${item.number} is out of the queue; it stays approved`,
  );
  const current = view.nextSlots.find(
    (slot) => item.at >= slot.start && item.at < slot.end,
  );
  return (
    <li className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:gap-4">
      <div className="flex shrink-0 items-baseline gap-2 sm:w-40 sm:flex-col sm:gap-0">
        <span className="font-medium tabular-nums">
          {clock(item.at, own)} {zoneCity(own)}
        </span>
        {own === view.timeZone ? null : (
          <span className="text-xs text-(--o-ink-2) tabular-nums">
            {clock(item.at, view.timeZone)} {zoneCity(view.timeZone)}
          </span>
        )}
      </div>
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-3 rounded-(--o-r-sm) text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--o-focus)"
        onClick={() => onProspect(item.number)}
      >
        <Favicon src={favicon} domain={item.domain} />
        <span className="min-w-0">
          <span className="block truncate">
            <ProspectName number={item.number} name={item.prospect} />
            {item.kind === "follow-up" ? (
              <span className="ml-2 text-xs text-(--o-ink-2)">Follow-up</span>
            ) : null}
          </span>
          <span className="block truncate text-xs text-(--o-ink-2)">
            {item.subject}
            {item.manual ? " · day picked by hand" : ""}
          </span>
        </span>
      </button>
      <div className="flex shrink-0 items-center gap-1">
        <ChoiceMenu
          label={`Move #${item.number} to another day`}
          value={current?.date ?? ""}
          options={view.nextSlots.map((slot) => ({
            value: slot.date,
            label: `${dayLabel(slot.start, own, new Date())} · ${clock(slot.start, own)}`,
            hint:
              own === view.timeZone
                ? undefined
                : `${clock(slot.start, view.timeZone)} ${zoneCity(view.timeZone)}`,
          }))}
          display={
            <span className="inline-flex items-center gap-1.5">
              <CalendarDotsIcon aria-hidden className="size-3.5" /> Move
            </span>
          }
          onChange={(date) => {
            if (date !== current?.date) move.mutate(date);
          }}
        />
        <Btn
          variant="quiet"
          icon={<PaperPlaneTiltIcon aria-hidden />}
          title="Open the email; send it from there now"
          onClick={() => onProspect(item.number)}
        >
          Send now
        </Btn>
        <Btn
          variant="quiet"
          className="o-icon-btn text-(--o-ink-2)"
          aria-label={`Take #${item.number} out of the queue`}
          title="Take out of the queue (stays approved)"
          pending={remove.isPending}
          icon={<XIcon aria-hidden />}
          onClick={() => remove.mutate(undefined)}
        />
      </div>
    </li>
  );
}

function WaitingRow({
  projectId,
  item,
  favicon,
  onProspect,
}: {
  projectId: string;
  item: OutreachScheduleView["waiting"][number];
  favicon: string | undefined;
  onProspect: (number: number) => void;
}) {
  const back = useScheduleAction(
    projectId,
    () =>
      setOutreachQueued({
        data: { projectId, number: item.number, queued: true },
      }),
    `#${item.number} is back in the queue`,
  );
  return (
    <li className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:gap-4">
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-3 rounded-(--o-r-sm) text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--o-focus)"
        onClick={() => onProspect(item.number)}
      >
        <Favicon src={favicon} domain={item.domain} />
        <span className="min-w-0">
          <span className="block truncate">
            <ProspectName number={item.number} name={item.prospect} />
          </span>
          <span className="block truncate text-xs text-(--o-ink-2)">
            {item.reason}
          </span>
        </span>
      </button>
      {item.held ? (
        <Btn
          size="sm"
          className="shrink-0 self-start sm:self-auto"
          pending={back.isPending}
          icon={<ArrowCounterClockwiseIcon aria-hidden />}
          onClick={() => back.mutate(undefined)}
        >
          Back in the queue
        </Btn>
      ) : null}
    </li>
  );
}

export function ScheduledTab({
  projectId,
  favicons,
  onProspect,
  onSettings,
}: {
  projectId: string;
  favicons: Record<number, string>;
  onProspect: (number: number) => void;
  onSettings: () => void;
}) {
  const query = useOutreachSchedule(projectId);
  const view = query.data;
  if (!view) {
    return (
      <Panel>
        {query.isError ? (
          <SectionMessage
            icon={WarningIcon}
            tone="bad"
            title="Couldn't load the schedule"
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
            {getStandardErrorMessage(query.error, "The schedule didn't load.")}
          </SectionMessage>
        ) : (
          <div className="o-load-line" role="status">
            <Spinner />
            Loading the schedule…
          </div>
        )}
      </Panel>
    );
  }
  const own = ownZone();
  const now = new Date();
  const days = new Map<string, OutreachScheduleItem[]>();
  for (const item of view.queue) {
    const key = dateKey(item.at, own);
    days.set(key, [...(days.get(key) ?? []), item]);
  }
  const dayNames = view.days
    .map((day) => ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][day - 1])
    .join(", ");
  return (
    <>
      <Panel className="space-y-3 px-5 py-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <h2 className="o-panel-title flex items-center gap-2">
              <StatusDot view={view} />
              {statusText(view)}
            </h2>
            <p className="text-(--o-ink-2)">
              {dayNames} at {view.time} {zoneCity(view.timeZone)}
              {view.nextSlots[0]
                ? ` (${clock(view.nextSlots[0].start, own)} ${zoneCity(own)})`
                : ""}
              , within{" "}
              {view.windowMinutes / 60 >= 1 && view.windowMinutes % 60 === 0
                ? `${view.windowMinutes / 60} h`
                : `${view.windowMinutes} min`}
              . At most {view.dailyMax} a day and {view.weeklyMax} a week.
            </p>
            <p className="flex flex-wrap items-center gap-1.5 text-xs text-(--o-ink-2)">
              <ClockIcon aria-hidden className="size-3.5" /> Scheduler: last
              check {ago(view.checkedAt)}
              <button
                type="button"
                className={btnClass("quiet", "sm")}
                onClick={onSettings}
              >
                Schedule settings
              </button>
            </p>
          </div>
          <span className="shrink-0">
            <PauseButton projectId={projectId} view={view} />
          </span>
        </div>
        <StaleWarning view={view} />
      </Panel>

      {view.queue.length === 0 ? (
        <Panel>
          <SectionMessage icon={CalendarBlankIcon} title="The queue is empty">
            An email you approve joins it by itself, on the next sending day
            with room.
          </SectionMessage>
        </Panel>
      ) : (
        [...days.entries()].map(([key, items]) => (
          <Panel key={key}>
            <PanelHead
              title={dayLabel(items[0]?.at ?? "", own, now)}
              count={`${items.length} ${items.length === 1 ? "email" : "emails"}`}
            />
            <RowList>
              {items.map((item) => (
                <ScheduleRow
                  key={item.number}
                  projectId={projectId}
                  item={item}
                  view={view}
                  favicon={favicons[item.number]}
                  onProspect={onProspect}
                />
              ))}
            </RowList>
          </Panel>
        ))
      )}

      {view.waiting.length ? (
        <Panel>
          <PanelHead
            title="Approved, not in the queue"
            count={view.waiting.length}
          />
          <RowList>
            {view.waiting.map((item) => (
              <WaitingRow
                key={item.number}
                projectId={projectId}
                item={item}
                favicon={favicons[item.number]}
                onProspect={onProspect}
              />
            ))}
          </RowList>
        </Panel>
      ) : null}
    </>
  );
}
