import { Link } from "@tanstack/react-router";
import {
  ArrowDownIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  TrendDownIcon,
} from "@phosphor-icons/react";
import { cssVars, fmtInt, Seg } from "@/client/components/optic";
import { formatRelativeTime } from "@/client/lib/relative-time";
import {
  FLOW_RANGES,
  FLOW_STEPS,
  type FlowRange,
  type FlowStepId,
  type FlowViewChannel,
} from "@/types/schemas/hub-flow";
import { shortDay } from "../discovery/discoveryQueries";
import { needHref } from "../hubQueries";
import type { Flow, FlowStep } from "./flowQueries";
import { changeOf, CHANNEL_OPTIONS, pct, type ViewStep } from "./flowView";

// Seenly growth hub, Flow (fork feature, see FORK-CHANGES.md): the eight
// steps from being found to paying as one funnel: per step its number,
// the change against the range before, the share that moves on, and how
// fresh its sources are; an empty step says why and links to its fix.
// Four steps a row in a panel of usual width, eight on wide screens, one
// under another on phones (`.o-flow` in optic/hub.css). Clicking a step
// opens its details below.

const LABELS: Record<FlowStepId, string> = {
  found: "Found",
  indexed: "Indexed",
  shown: "Shown",
  visited: "Visited",
  clicked: "Clicked",
  signed_up: "Signed up",
  store: "Store",
  paying: "Paying",
};

/** The stalest connected source, or why none gives numbers (the open
 *  step's details list every source). */
function sourcesLine(sources: FlowStep["sources"]): {
  tone: "good" | "warn" | "bad" | "none";
  text: string;
} {
  const connected = sources.filter((source) => source.connected);
  const failing = connected.find((source) => source.failing);
  if (failing) {
    return { tone: "bad", text: `${failing.label}: last run failed` };
  }
  if (connected.length === 0) return { tone: "none", text: "Not connected" };
  const waiting = connected.find((source) => !source.lastSuccessAt);
  if (waiting) {
    return { tone: "warn", text: `${waiting.label}: not synced yet` };
  }
  const stalest = connected.reduce((a, b) =>
    (a.lastSuccessAt ?? "") <= (b.lastSuccessAt ?? "") ? a : b,
  );
  return {
    tone: "good",
    text: `${stalest.label} · ${formatRelativeTime(stalest.lastSuccessAt ?? "")}`,
  };
}

const TONE_COLOR = {
  good: "var(--o-good)",
  warn: "var(--o-warn)",
  bad: "var(--o-bad)",
  none: "var(--o-ink-3)",
} as const;

function SourcesLine({ sources }: { sources: FlowStep["sources"] }) {
  const line = sourcesLine(sources);
  return (
    <span className="o-flow-src">
      <i className="o-dot" style={cssVars({ "--c": TONE_COLOR[line.tone] })} />
      <span className="truncate">{line.text}</span>
    </span>
  );
}

/** "↑ 86% from 73"; neutral when the range before is only partly covered. */
function ChangeLine({ step }: { step: ViewStep }) {
  if (!step.split) {
    return <span className="o-flow-chg o-nil">All channels</span>;
  }
  if (step.previous === null) {
    return (
      <span className="o-flow-chg o-nil">
        {step.id === "indexed" ? "Today's state" : "No range before"}
      </span>
    );
  }
  const change = changeOf(step.value, step.previous, {
    partial: step.partial,
  });
  if (!change) return <span className="o-flow-chg" />;
  if (change.direction === "flat") {
    return (
      <span className="o-flow-chg o-nil">
        Same as before ({fmtInt(step.previous)})
      </span>
    );
  }
  return (
    <span className="o-flow-chg">
      <span
        className="o-flow-delta"
        data-tone={change.tone}
        title={change.title}
      >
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
      <span className="truncate text-(--o-ink-3)">
        from {fmtInt(step.previous)}
        {step.partial ? " · partial" : ""}
      </span>
    </span>
  );
}

/** "36.5% of sitemap pages are indexed by Google (57.5% before)". */
function nextText(step: ViewStep): string {
  const next = step.toNext;
  if (!next) return "";
  if (next.share === null) return next.label;
  const before =
    next.previous !== null ? ` (${pct(next.previous)} before)` : "";
  return `${pct(next.share)} ${next.label}${before}`;
}

function NextLine({ step }: { step: ViewStep }) {
  const next = step.toNext;
  if (!next) return <span className="o-flow-next" />;
  const before =
    next.previous !== null ? ` (${pct(next.previous)} before)` : "";
  return (
    <span className="o-flow-next">
      <ArrowRightIcon aria-hidden />
      <span className="o-flow-clamp">
        {next.share === null ? (
          <span className="text-(--o-ink-3)">{next.label}</span>
        ) : (
          <>
            <b>{pct(next.share)}</b> {next.label}
            {before}
          </>
        )}
      </span>
    </span>
  );
}

export function StepTags({ step, drop }: { step: ViewStep; drop: boolean }) {
  return (
    <>
      {step.testData ? (
        <span className="o-badge o-flow-badge" data-tone="warn">
          Test data
        </span>
      ) : null}
      {step.fallback ? (
        <span className="o-badge o-flow-badge" data-tone="info">
          Fallback
        </span>
      ) : null}
      {drop ? (
        <span className="o-badge o-flow-badge" data-tone="bad">
          Drop-off
        </span>
      ) : null}
    </>
  );
}

function StepCard({
  projectId,
  step,
  index,
  selected,
  drop,
  onSelect,
}: {
  projectId: string;
  step: ViewStep;
  index: number;
  selected: boolean;
  drop: boolean;
  onSelect: () => void;
}) {
  const { empty } = step;
  return (
    <li
      className="o-flow-step"
      data-selected={selected ? "" : undefined}
      data-empty={empty ? "" : undefined}
      data-dim={step.split ? undefined : ""}
    >
      <span className="o-flow-head">
        <button
          type="button"
          className="o-flow-pick"
          aria-pressed={selected}
          onClick={onSelect}
          title={
            empty
              ? `${empty.reason} ${empty.fix}.`
              : [`${fmtInt(step.value)} ${step.unit}`, nextText(step)]
                  .filter(Boolean)
                  .join(". ")
          }
        >
          <span className="o-flow-n" aria-hidden>
            {index + 1}
          </span>
          {step.label}
        </button>
        <StepTags step={step} drop={drop} />
      </span>
      {empty ? (
        <>
          <span className="o-flow-reason">{empty.reason}</span>
          <span className="o-flow-fix">
            {empty.href ? (
              <Link
                to={needHref(projectId, empty.href)}
                className="o-flow-fix-link"
              >
                {empty.fix}
                <ArrowRightIcon aria-hidden />
              </Link>
            ) : (
              <span>{empty.fix}</span>
            )}
          </span>
        </>
      ) : (
        <>
          <span className="o-flow-v">{fmtInt(step.value)}</span>
          <span className="o-flow-unit">{step.unit}</span>
          <ChangeLine step={step} />
          <NextLine step={step} />
        </>
      )}
      <SourcesLine sources={step.sources} />
    </li>
  );
}

/** A step while the flow loads: the same rows, ghost content. */
function GhostCard({ id, index }: { id: FlowStepId; index: number }) {
  return (
    <li className="o-flow-step" data-ghost="" aria-hidden>
      <span className="o-flow-head">
        <span className="o-flow-pick">
          <span className="o-flow-n">{index + 1}</span>
          {LABELS[id]}
        </span>
      </span>
      <span className="o-flow-v">
        <span className="o-ghost" style={{ width: 64, height: 24 }} />
      </span>
      <span className="o-flow-unit">
        <span className="o-ghost" style={{ width: "70%" }} />
      </span>
      <span className="o-flow-chg">
        <span className="o-ghost" style={{ width: 80 }} />
      </span>
      <span className="o-flow-next">
        <span className="o-ghost" style={{ width: "86%" }} />
      </span>
      <span className="o-flow-src">
        <span className="o-ghost" style={{ width: 96 }} />
      </span>
    </li>
  );
}

function rangeText(flow: Flow): string {
  const { current, previous } = flow.ranges;
  const now = current.visits ?? current.crawls;
  const before = previous.visits ?? previous.crawls;
  if (!now || !before) return "";
  return `${shortDay(now.start)} – ${shortDay(now.end)} against ${shortDay(before.start)} – ${shortDay(before.end)}. Each source counts its own days.`;
}

export function DropOff({
  steps,
  drop,
  days,
}: {
  steps: ViewStep[] | undefined;
  drop: ViewStep | null;
  days: FlowRange;
}) {
  if (!steps) {
    return (
      <p className="o-flow-drop">
        <span className="o-ghost" style={{ width: "min(480px, 80%)" }} />
      </p>
    );
  }
  if (!drop?.toNext || drop.toNext.share === null) {
    const stuck = steps.find((step) => step.empty);
    return (
      <p className="o-flow-drop">
        <TrendDownIcon aria-hidden />
        <span>
          No step has a share to compare yet
          {stuck ? `: ${LABELS[stuck.id]} is empty first.` : "."}
        </span>
      </p>
    );
  }
  const before =
    drop.toNext.previous !== null
      ? `, against ${pct(drop.toNext.previous)} the ${days} days before`
      : "";
  return (
    <p className="o-flow-drop">
      <TrendDownIcon aria-hidden />
      <span>
        The biggest drop-off is after <b>{LABELS[drop.id]}</b>: only{" "}
        {pct(drop.toNext.share)} {drop.toNext.label}
        {before}.
      </span>
    </p>
  );
}

export function FlowFunnel({
  projectId,
  flow,
  steps,
  drop,
  selected,
  days,
  channel,
  onView,
}: {
  projectId: string;
  /** undefined while the first answer loads. */
  flow: Flow | undefined;
  steps: ViewStep[] | undefined;
  drop: ViewStep | null;
  selected: FlowStepId;
  days: FlowRange;
  channel: FlowViewChannel;
  onView: (next: {
    days?: FlowRange;
    channel?: FlowViewChannel;
    step?: FlowStepId;
  }) => void;
}) {
  return (
    <section
      className="o-panel o-thick o-cast o-flow"
      aria-labelledby="hub-flow-title"
      aria-busy={steps ? undefined : true}
    >
      <div className="o-ov-top">
        <div className="o-ov-head o-hub-wrap">
          <h2 id="hub-flow-title">From found to paying</h2>
          <span className="o-grow" />
          <Seg
            label="Channel"
            size="sm"
            value={channel}
            onChange={(next) => onView({ channel: next })}
            options={CHANNEL_OPTIONS}
          />
          <Seg
            label="Period"
            size="sm"
            value={days}
            onChange={(next) => onView({ days: next })}
            options={FLOW_RANGES.map((value) => ({
              value,
              label: `${value} days`,
            }))}
          />
        </div>
        <p className="o-flow-sub">
          {flow ? (
            rangeText(flow) || `Last ${days} days against the ${days} before.`
          ) : (
            <span className="o-ghost" style={{ width: "min(420px, 70%)" }} />
          )}
        </p>
      </div>
      <ol className="o-flow-steps">
        {steps
          ? steps.map((step, index) => (
              <StepCard
                key={step.id}
                projectId={projectId}
                step={step}
                index={index}
                selected={step.id === selected}
                drop={step.id === drop?.id}
                onSelect={() => onView({ step: step.id })}
              />
            ))
          : FLOW_STEPS.map((id, index) => (
              <GhostCard key={id} id={id} index={index} />
            ))}
      </ol>
      <DropOff steps={steps} drop={drop} days={days} />
    </section>
  );
}
