import { Link } from "@tanstack/react-router";
import {
  ArrowDownIcon,
  ArrowRightIcon,
  ArrowUpIcon,
} from "@phosphor-icons/react";
import { cssVars, fmtInt, Seg } from "@/client/components/optic";
import { formatRelativeTime } from "@/client/lib/relative-time";
import { listNames } from "@/shared/hubFormat";
import {
  FLOW_RANGES,
  FLOW_STEPS,
  type FlowRange,
  type FlowStepId,
  type FlowViewChannel,
} from "@/types/schemas/hub-flow";
import { shortDay } from "../discovery/discoveryQueries";
import { needHref } from "../hubQueries";
import { SANDBOX_LABEL, SANDBOX_TITLE } from "../hubStatus";
import type { Flow, FlowStep } from "./flowQueries";
import { DropOff } from "./DropOff";
import {
  changeOf,
  CHANNEL_OPTIONS,
  pct,
  STEP_LABELS,
  type ViewStep,
} from "./flowView";

// Seenly growth hub, Flow (fork feature, see FORK-CHANGES.md): the eight
// steps from being found to paying as one funnel: per step its number,
// the change against the range before, the share that moves on, and how
// fresh its sources are; an empty step says why and links to its fix.
// Four steps a row in a panel of usual width, eight on wide screens, one
// under another on phones (`.o-flow` in optic/hub.css). Clicking a step
// opens its details below.

/** The sources behind the number a channel shows: Shown counts Google's
 *  and Bing's impressions, one engine's for its channel. */
const SHOWN_SOURCES: Partial<Record<FlowViewChannel, string[]>> = {
  google: ["search_console"],
  bing: ["bing"],
};

function lineSources(step: ViewStep, channel: FlowViewChannel) {
  if (step.id !== "shown" || !step.split) return step.sources;
  const ids = SHOWN_SOURCES[channel] ?? ["search_console", "bing"];
  return step.sources.filter((source) => ids.includes(source.id));
}

/** The connected sources and the stalest one's age, or why none gives
 *  numbers (the open step's details list every source). */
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
    text: `${listNames(connected.map((source) => source.label))} · ${formatRelativeTime(stalest.lastSuccessAt ?? "")}`,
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
      <span>{line.text}</span>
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

/** "36.5% of sitemap pages are indexed by Google (57.5% before)"; empty
 *  when the share has no number. */
function nextText(step: ViewStep): string {
  const next = step.toNext;
  if (!next || next.share === null) return step.nextNote ?? "";
  const before =
    next.previous !== null ? ` (${pct(next.previous)} before)` : "";
  return `${pct(next.share)} ${next.label}${before}`;
}

/** The share that moves on. Without a number there is no line, unless
 *  the step says why (payments are not split by channel). */
function NextLine({ step }: { step: ViewStep }) {
  const next = step.toNext;
  if (!next || (next.share === null && !step.nextNote)) {
    return <span className="o-flow-next" />;
  }
  const before =
    next.previous !== null ? ` (${pct(next.previous)} before)` : "";
  return (
    <span className="o-flow-next">
      <ArrowRightIcon aria-hidden />
      <span className="o-flow-clamp">
        {next.share === null ? (
          <span className="text-(--o-ink-3)">{step.nextNote}</span>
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
        <span
          className="o-badge o-flow-badge"
          data-tone="warn"
          title={SANDBOX_TITLE}
        >
          {SANDBOX_LABEL}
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
  channel,
  onSelect,
}: {
  projectId: string;
  step: ViewStep;
  index: number;
  selected: boolean;
  drop: boolean;
  channel: FlowViewChannel;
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
      <SourcesLine sources={lineSources(step, channel)} />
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
          {STEP_LABELS[id]}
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
                channel={channel}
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
