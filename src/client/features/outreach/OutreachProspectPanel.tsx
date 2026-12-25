/* eslint-disable max-lines -- the prospect slide-over and its sections (fork feature) */
import { useId, useState, type ReactNode } from "react";
import {
  CheckCircleIcon,
  ArrowSquareOutIcon,
  LinkIcon,
  PencilSimpleIcon,
  CalendarDotsIcon,
  PaperPlaneTiltIcon,
  ArrowCounterClockwiseIcon,
  XIcon,
} from "@phosphor-icons/react";
import {
  Btn,
  btnClass,
  ConfirmAction,
  GlassDialog,
} from "@/client/components/optic";
import { Field, FieldLabel } from "@/client/components/ui/field";
import { Input } from "@/client/components/ui/input";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/client/components/ui/sheet";
import { Textarea } from "@/client/components/ui/textarea";
import { LinkTrafficSection } from "@/client/features/posthog/LinkTraffic";
import { Note } from "@/client/features/settings/optic/layout";
import {
  Favicon,
  formatNumber,
  ProspectName,
  ScorePill,
  StatusBadge,
  Tag,
  useProspectMutation,
} from "@/client/features/outreach/outreachUi";
import { OutreachTimeline } from "@/client/features/outreach/OutreachTimeline";
import { bothTimes } from "@/client/features/outreach/scheduleTime";
import {
  approveOutreach,
  checkOutreachLink,
  editOutreachEmail,
  moveOutreachStatus,
  recordManualOutreach,
  sendOutreach,
  undoOutreachApproval,
} from "@/serverFunctions/outreach";
import {
  OUTREACH_STATUS_MOVE_LABELS,
  type OutreachAngle,
  type OutreachLimits,
  type OutreachProspect,
  type OutreachSettingsView,
  outreachSendBlocker,
  type OutreachStatusMove,
} from "@/shared/outreach";

// The slide-over for one prospect: the email exactly as it goes out, the
// owner's actions on it, and everything known about the prospect.

const LINK =
  "text-(--o-accent-text) underline-offset-4 hover:underline focus-visible:underline";

/** One block of the slide-over: a small title, then its content. */
function Block({
  title,
  aside,
  children,
}: {
  title: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2.5 px-6 py-5 shadow-[inset_0_1px_0_var(--o-line)] first:shadow-none">
      <div className="flex min-h-7 items-center gap-2">
        <h3 className="o-sub-title">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function OutreachProspectPanel({
  projectId,
  prospect,
  favicon,
  angles,
  limits,
  settings,
  onClose,
}: {
  projectId: string;
  prospect: OutreachProspect;
  favicon: string | undefined;
  angles: OutreachAngle[];
  limits: OutreachLimits;
  settings: OutreachSettingsView;
  onClose: () => void;
}) {
  const angle = angles.find((item) => item.key === prospect.angle);
  // A modal sheet over the page: Escape and a click on the backdrop close it,
  // and focus stays inside while it is open.
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        side="right"
        showCloseButton={false}
        className="o-thick o-cast isolate gap-0 overflow-hidden rounded-[18px] border-0 bg-(--o-float-face) p-0 font-(family-name:--o-font) text-[13px] leading-5 text-(--o-ink) backdrop-blur-[28px] data-[side=right]:inset-y-3 data-[side=right]:right-3 data-[side=right]:h-auto data-[side=right]:w-[min(672px,calc(100vw-24px))] data-[side=right]:border-l-0 data-[side=right]:sm:max-w-none"
      >
        <header className="flex items-start gap-3 px-6 pt-4 pb-4 shadow-[inset_0_-1px_0_var(--o-line)]">
          <div className="min-w-0 flex-1 space-y-1 pt-1">
            <div className="flex items-center gap-2">
              <Favicon src={favicon} domain={prospect.domain} />
              <SheetTitle className="truncate text-xl leading-7 font-semibold tracking-[-0.015em] text-(--o-ink)">
                <ProspectName
                  number={prospect.number}
                  name={prospect.prospect}
                />
              </SheetTitle>
            </div>
            <SheetDescription className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-(--o-ink-2)">
              <StatusBadge prospect={prospect} />
              <span className="text-(--o-ink-3)">·</span>
              <span
                className={
                  prospect.action.who === "owner"
                    ? "font-medium text-(--o-accent-text)"
                    : "text-(--o-ink-2)"
                }
              >
                {prospect.nextStep}
              </span>
            </SheetDescription>
          </div>
          <SheetClose
            render={
              <button
                type="button"
                className={`${btnClass("quiet", "sm")} o-icon-btn`}
                aria-label="Close"
              />
            }
          >
            <XIcon aria-hidden />
          </SheetClose>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">
          <EmailSection
            projectId={projectId}
            prospect={prospect}
            limits={limits}
            settings={settings}
          />

          <Block title="Prospect">
            <dl className="grid grid-cols-[6rem_1fr] gap-x-3 gap-y-1.5 sm:grid-cols-[8rem_1fr]">
              <dt className="text-(--o-ink-2)">Their page</dt>
              <dd className="min-w-0">
                <a
                  className={`inline-flex max-w-full items-center gap-1 ${LINK}`}
                  href={prospect.theirPage}
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  <span className="truncate">{prospect.theirPageTitle}</span>
                  <ArrowSquareOutIcon aria-hidden className="size-3 shrink-0" />
                </a>
              </dd>
              <dt className="text-(--o-ink-2)">Our page</dt>
              <dd className="break-words">
                {prospect.ourPageUrl ? (
                  <a
                    className={LINK}
                    href={prospect.ourPageUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    {prospect.ourPage}
                  </a>
                ) : (
                  prospect.ourPage
                )}
              </dd>
              <dt className="text-(--o-ink-2)">Contact</dt>
              <dd className="min-w-0">
                {prospect.contact.kind === "none" ? (
                  "None found"
                ) : prospect.contact.kind === "form" ? (
                  <a
                    className={`block truncate ${LINK}`}
                    href={prospect.contact.value}
                    target="_blank"
                    rel="noreferrer noopener"
                    title={prospect.contact.value}
                  >
                    Contact form ·{" "}
                    {prospect.contact.value.replace(
                      /^https?:\/\/(www\.)?/u,
                      "",
                    )}
                  </a>
                ) : (
                  <span
                    className="block truncate"
                    title={prospect.contact.value}
                  >
                    {prospect.contact.value}
                  </span>
                )}
                {"note" in prospect.contact && prospect.contact.note ? (
                  <span className="block text-(--o-ink-2)">
                    {prospect.contact.note}
                  </span>
                ) : null}
              </dd>
              <dt className="text-(--o-ink-2)">Angle</dt>
              <dd>
                {angle ? angle.label : (prospect.angle ?? "Not set")}
                {prospect.angleNote ? (
                  <span className="text-(--o-ink-2)">
                    {" "}
                    — {prospect.angleNote}
                  </span>
                ) : null}
              </dd>
              {prospect.gain ? (
                <>
                  <dt className="text-(--o-ink-2)">Gain</dt>
                  <dd>{prospect.gain}</dd>
                </>
              ) : null}
              {prospect.notes ? (
                <>
                  <dt className="text-(--o-ink-2)">Notes</dt>
                  <dd className="whitespace-pre-wrap">{prospect.notes}</dd>
                </>
              ) : null}
              {prospect.replySummary ? (
                <>
                  <dt className="text-(--o-ink-2)">Latest reply</dt>
                  <dd>
                    <span className="text-(--o-ink-2)">
                      {prospect.replyAt}:{" "}
                    </span>
                    {prospect.replySummary}
                  </dd>
                </>
              ) : null}
              {prospect.closedReason ? (
                <>
                  <dt className="text-(--o-ink-2)">Closed</dt>
                  <dd>{prospect.closedReason}</dd>
                </>
              ) : null}
            </dl>
          </Block>

          <ScoreSection prospect={prospect} />
          <LinkSection projectId={projectId} prospect={prospect} />
          <MovesSection projectId={projectId} prospect={prospect} />

          <Block title="History">
            <OutreachTimeline history={prospect.history} />
          </Block>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function ManualSend({
  projectId,
  prospect,
  limits,
  disabled,
}: {
  projectId: string;
  prospect: OutreachProspect;
  limits: OutreachLimits;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [sentOn, setSentOn] = useState(limits.today);
  const dateId = useId();
  const kind = !prospect.sentAt
    ? "first"
    : prospect.status === "replied" ||
        prospect.status === "linked" ||
        prospect.messageKind === "reply-out"
      ? "reply-out"
      : "follow-up";
  const channel = kind === "reply-out" ? "email" : prospect.contact.kind;
  const record = useProspectMutation(
    projectId,
    () =>
      recordManualOutreach({
        data: {
          projectId,
          number: prospect.number,
          channel: channel === "form" ? "form" : "email",
          sentOn,
          kind,
        },
      }),
    "Manual send recorded",
  );
  if (
    channel === "none" ||
    ["declined", "dropped", "no reply", "follow-up sent"].includes(
      prospect.status,
    ) ||
    (kind === "follow-up" && prospect.followUpAt) ||
    (prospect.messageKind &&
      !prospect.messageSentAt &&
      prospect.messageKind !== kind)
  )
    return null;
  const label =
    kind === "first"
      ? "Mark as sent manually"
      : kind === "follow-up"
        ? "Record manual follow-up"
        : "Record manual reply";
  return (
    <>
      <Btn
        variant="quiet"
        size="sm"
        disabled={disabled}
        pending={record.isPending}
        onClick={() => setOpen(true)}
      >
        {label}
      </Btn>
      {open ? (
        <ConfirmAction
          tone="default"
          title={label + "?"}
          confirmLabel="Record send"
          onClose={() => setOpen(false)}
          onConfirm={() => {
            const field = document.getElementById(dateId);
            if (field instanceof HTMLInputElement && !field.reportValidity())
              return;
            setOpen(false);
            record.mutate(undefined);
          }}
          extra={
            <label className="o-dialog-type" htmlFor={dateId}>
              <span>Date sent ({limits.timeZone})</span>
              <input
                className="o-input"
                id={dateId}
                type="date"
                required
                value={sentOn}
                min={kind === "first" ? undefined : prospect.sentAt}
                max={limits.today}
                onChange={(e) => setSentOn(e.target.value)}
              />
            </label>
          }
        >
          Confirm you already{" "}
          {channel === "form" ? "submitted the form" : "sent the email"} for{" "}
          {prospect.site}. This only updates the history and counts. No message
          will be sent.
          {prospect.messageKind && !prospect.messageSentAt
            ? " The saved draft will leave the queue."
            : ""}
        </ConfirmAction>
      ) : null}
    </>
  );
}

function EmailSection({
  projectId,
  prospect,
  limits,
  settings,
}: {
  projectId: string;
  prospect: OutreachProspect;
  limits: OutreachLimits;
  settings: OutreachSettingsView;
}) {
  const [editing, setEditing] = useState(false);
  const [confirmSend, setConfirmSend] = useState(false);
  const [subject, setSubject] = useState(prospect.subject);
  const [body, setBody] = useState(prospect.body);
  const approve = useProspectMutation(
    projectId,
    () =>
      approveOutreach({
        data: {
          projectId,
          number: prospect.number,
          expectedHash: prospect.hash,
        },
      }),
    "Approved",
  );
  const undo = useProspectMutation(
    projectId,
    () =>
      undoOutreachApproval({ data: { projectId, number: prospect.number } }),
    "Approval undone",
  );
  const edit = useProspectMutation(
    projectId,
    () =>
      editOutreachEmail({
        data: {
          projectId,
          number: prospect.number,
          subject,
          body,
          expectedHash: prospect.hash,
        },
      }),
    "Email saved",
  );
  const send = useProspectMutation(
    projectId,
    (channel: "email" | "form") =>
      sendOutreach({ data: { projectId, number: prospect.number, channel } }),
    "Sent",
  );

  const busy =
    approve.isPending || undo.isPending || edit.isPending || send.isPending;
  const manual = (
    <ManualSend
      key={prospect.number}
      projectId={projectId}
      prospect={prospect}
      limits={limits}
      disabled={busy}
    />
  );
  if (!prospect.subject && !prospect.body) {
    return (
      <Block
        title={prospect.contact.kind === "form" ? "Contact form" : "Email"}
      >
        <p className="text-(--o-ink-2)">
          {prospect.messageSentAt
            ? `Sent manually on ${prospect.messageSentAt}. No message text saved.`
            : "No draft saved."}
        </p>
        {manual}
      </Block>
    );
  }

  const pending = !prospect.messageSentAt;
  const channel = prospect.contact.kind === "form" ? "form" : "email";
  const blocker = pending
    ? outreachSendBlocker(prospect, limits, channel)
    : null;
  const mailOff = channel === "email" && !settings.mailReady;

  return (
    <Block
      title={
        <span className="first-letter:uppercase">{emailTitle(prospect)}</span>
      }
      aside={
        pending && !editing ? (
          <Btn
            variant="quiet"
            size="sm"
            className="ml-auto"
            icon={<PencilSimpleIcon aria-hidden />}
            onClick={() => {
              setSubject(prospect.subject);
              setBody(prospect.body);
              setEditing(true);
            }}
          >
            Edit
          </Btn>
        ) : null
      }
    >
      <div className="rounded-(--o-r-ctl) bg-(--o-fill) p-4 shadow-[inset_0_0_0_1px_var(--o-line)]">
        <Envelope prospect={prospect} settings={settings} />
        {editing ? (
          <div className="space-y-2">
            <Input
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              aria-label="Subject"
            />
            <Textarea
              className="h-72 field-sizing-fixed font-mono"
              value={body}
              onChange={(event) => setBody(event.target.value)}
              aria-label="Body"
            />
            <p className="text-xs text-(--o-ink-3)">
              The signature is added automatically. An approved email stays
              approved with your edit.
            </p>
            <div className="flex gap-2">
              <Btn
                variant="primary"
                size="sm"
                pending={edit.isPending}
                disabled={busy}
                onClick={() =>
                  edit.mutate(undefined, {
                    onSuccess: (r) => r.ok && setEditing(false),
                  })
                }
              >
                Save
              </Btn>
              <Btn variant="quiet" size="sm" onClick={() => setEditing(false)}>
                Cancel
              </Btn>
            </div>
          </div>
        ) : (
          <>
            <div className="mb-3 font-semibold">{prospect.subject}</div>
            <pre className="font-(family-name:--o-font) leading-relaxed break-words whitespace-pre-wrap">
              {prospect.body}
            </pre>
          </>
        )}
      </div>

      {prospect.problems.length ? (
        <Note tone="warn">{prospect.problems.join(" ")}</Note>
      ) : null}
      {prospect.approval && prospect.approval.state !== "valid" ? (
        <Note tone="warn">
          The email changed after approval. Approve it again.
        </Note>
      ) : null}

      {pending && !editing ? (
        <div className="flex flex-wrap items-center gap-2">
          {prospect.canApprove ? (
            <Btn
              variant="primary"
              size="sm"
              pending={approve.isPending}
              disabled={busy}
              icon={<CheckCircleIcon aria-hidden />}
              onClick={() => approve.mutate(undefined)}
            >
              Approve this exact email
            </Btn>
          ) : null}
          {prospect.status === "approved" && channel === "email" ? (
            <Btn
              variant="primary"
              size="sm"
              pending={send.isPending}
              disabled={busy || Boolean(blocker) || mailOff}
              icon={<PaperPlaneTiltIcon aria-hidden />}
              onClick={() => setConfirmSend(true)}
            >
              Send now
            </Btn>
          ) : null}
          {prospect.canUndo ? (
            <Btn
              variant="quiet"
              size="sm"
              pending={undo.isPending}
              disabled={busy}
              icon={<ArrowCounterClockwiseIcon aria-hidden />}
              onClick={() => undo.mutate(undefined)}
            >
              Undo approval
            </Btn>
          ) : null}
          {prospect.status === "approved" &&
          channel === "email" &&
          (blocker || mailOff) ? (
            <span className="text-(--o-ink-2)">
              {blocker ??
                `Sending from the app is off: ${settings.mailProblem}`}
            </span>
          ) : null}
        </div>
      ) : null}
      {pending && !editing ? (
        <ScheduleLine prospect={prospect} settings={settings} />
      ) : null}
      {!editing ? manual : null}
      {confirmSend ? (
        <ConfirmAction
          tone="default"
          title={`Send this email to ${prospect.contact.value} now?`}
          confirmLabel="Send now"
          onConfirm={() => {
            setConfirmSend(false);
            send.mutate("email");
          }}
          onClose={() => setConfirmSend(false)}
        >
          It goes out right away, outside the schedule.
        </ConfirmAction>
      ) : null}
    </Block>
  );
}

function emailTitle(prospect: OutreachProspect) {
  if (prospect.manualSend)
    return `Sent manually (${prospect.messageSentAt}) · saved draft, final wording unverified`;
  if (prospect.messageSentAt) return `Last sent (${prospect.messageSentAt})`;
  const kind = prospect.messageKind ?? "first";
  return prospect.approval?.state === "valid"
    ? `Approved ${kind} email`
    : `${kind} email to approve`;
}

/** The email's From and To (or the contact form) lines. */
function Envelope({
  prospect,
  settings,
}: {
  prospect: OutreachProspect;
  settings: OutreachSettingsView;
}) {
  return (
    <div className="mb-2 space-y-0.5 text-(--o-ink-2)">
      <div>
        <span className="text-(--o-ink-3)">From:</span>{" "}
        {settings.senderName || "—"} &lt;{settings.senderEmail || "not set"}
        &gt;
      </div>
      <div className="break-all">
        <span className="text-(--o-ink-3)">
          {prospect.contact.kind === "form" ? "Form:" : "To:"}
        </span>{" "}
        {prospect.contact.value || "—"}
      </div>
    </div>
  );
}

/** Where an approved email stands in the send schedule. */
function ScheduleLine({
  prospect,
  settings,
}: {
  prospect: OutreachProspect;
  settings: OutreachSettingsView;
}) {
  const schedule = prospect.schedule;
  if (prospect.status !== "approved" || !schedule) return null;
  return (
    <p className="flex items-start gap-2 text-(--o-ink-2)">
      <CalendarDotsIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>
        {schedule.at
          ? `Scheduled: ${bothTimes(schedule.at, settings.scheduleTimeZone)}${settings.schedulePaused ? " (sending is paused)" : ""}.`
          : `Not in the send queue${schedule.note ? `: ${schedule.note}` : "."}`}
      </span>
    </p>
  );
}

function ScoreSection({ prospect }: { prospect: OutreachProspect }) {
  return (
    <Block
      title="Score"
      aside={
        <>
          <ScorePill prospect={prospect} />
          {prospect.score?.band ? (
            <span className="text-(--o-ink-2)">{prospect.score.band}</span>
          ) : null}
        </>
      }
    >
      {prospect.score ? (
        <ul className="space-y-1">
          {prospect.score.parts.map((part) => (
            <li
              key={part.key}
              className="grid grid-cols-[1fr_auto] gap-x-2 sm:grid-cols-[9rem_3rem_1fr]"
            >
              <span className="text-(--o-ink-2)">{part.label}</span>
              <span className="tabular-nums">
                {part.value ?? "?"}/{part.max}
              </span>
              <span className="col-span-2 text-xs text-(--o-ink-2) sm:col-span-1 sm:text-[13px]">
                {part.reason}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-(--o-ink-2)">Not scored yet.</p>
      )}
      {prospect.metrics && !prospect.score ? (
        <p className="text-(--o-ink-2)">
          Authority {formatNumber(prospect.metrics.authority)} · traffic{" "}
          {formatNumber(prospect.metrics.traffic)}
          {prospect.metrics.trafficLocation
            ? ` (${prospect.metrics.trafficLocation})`
            : ""}{" "}
          · referring domains {formatNumber(prospect.metrics.referringDomains)}{" "}
          · {prospect.metrics.source},{" "}
          {prospect.metrics.measuredAt.slice(0, 10)}
        </p>
      ) : null}
    </Block>
  );
}

function LinkSection({
  projectId,
  prospect,
}: {
  projectId: string;
  prospect: OutreachProspect;
}) {
  const check = useProspectMutation(projectId, () =>
    checkOutreachLink({ data: { projectId, number: prospect.number } }),
  );
  const contacted =
    ["sent", "follow-up sent", "replied", "linked"].includes(prospect.status) ||
    prospect.linkUrl;
  if (!contacted) return null;
  return (
    <Block
      title="Link"
      aside={
        <Btn
          variant="quiet"
          size="sm"
          className="ml-auto"
          pending={check.isPending}
          icon={<LinkIcon aria-hidden />}
          onClick={() => check.mutate(undefined)}
        >
          Check now
        </Btn>
      }
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {prospect.linkUrl ? (
          <a
            className={`break-all ${LINK}`}
            href={prospect.linkUrl}
            target="_blank"
            rel="noreferrer noopener"
          >
            {prospect.linkUrl}
          </a>
        ) : (
          <span className="text-(--o-ink-2)">No link found yet.</span>
        )}
        {prospect.rel ? <Tag>{prospect.rel}</Tag> : null}
        {prospect.linkLost ? (
          <span className="text-xs text-(--o-bad)">Lost</span>
        ) : null}
        <span className="text-(--o-ink-2)">
          Checked {prospect.linkCheckedAt || "never"}
        </span>
      </div>
      {/* PostHog visits and signups from this link. */}
      <LinkTrafficSection projectId={projectId} number={prospect.number} />
    </Block>
  );
}

function MovesSection({
  projectId,
  prospect,
}: {
  projectId: string;
  prospect: OutreachProspect;
}) {
  const [asking, setAsking] = useState<"drop" | "decline" | null>(null);
  const [reason, setReason] = useState("");
  const reasonId = useId();
  const move = useProspectMutation(
    projectId,
    (vars: { move: OutreachStatusMove; reason?: string }) =>
      moveOutreachStatus({
        data: { projectId, number: prospect.number, ...vars },
      }),
  );
  if (!prospect.statusMoves.length) return null;
  return (
    <Block title="Status">
      <div className="flex flex-wrap gap-2">
        {prospect.statusMoves.map((item) => (
          <Btn
            key={item}
            variant={
              item === "drop" || item === "decline" ? "danger" : "secondary"
            }
            size="sm"
            disabled={move.isPending}
            onClick={() => {
              if (item === "drop" || item === "decline") {
                setReason("");
                setAsking(item);
                return;
              }
              move.mutate({ move: item });
            }}
          >
            {OUTREACH_STATUS_MOVE_LABELS[item]}
          </Btn>
        ))}
      </div>
      {asking === "decline" ? (
        <ConfirmAction
          title="Mark declined?"
          confirmLabel="Mark declined"
          onConfirm={() => {
            setAsking(null);
            move.mutate({ move: "decline" });
          }}
          onClose={() => setAsking(null)}
        >
          They will never be emailed again.
        </ConfirmAction>
      ) : null}
      {asking === "drop" ? (
        <GlassDialog
          title="Drop this prospect?"
          size="sm"
          onClose={() => setAsking(null)}
        >
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!reason.trim()) return;
              setAsking(null);
              move.mutate({ move: "drop", reason });
            }}
          >
            <Field>
              <FieldLabel htmlFor={reasonId}>Why drop it?</FieldLabel>
              <Input
                id={reasonId}
                autoFocus
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </Field>
            <div className="o-dialog-actions">
              <Btn variant="quiet" onClick={() => setAsking(null)}>
                Cancel
              </Btn>
              <Btn type="submit" variant="destroy" disabled={!reason.trim()}>
                Drop
              </Btn>
            </div>
          </form>
        </GlassDialog>
      ) : null}
    </Block>
  );
}
