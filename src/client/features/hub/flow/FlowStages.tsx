import { Fragment } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRightIcon, TrendDownIcon } from "@phosphor-icons/react";
import {
  cssVars,
  fmtInt,
  Panel,
  PanelHead,
  Seg,
} from "@/client/components/optic";
import { Ghost, InfoTip } from "@/client/features/dashboard/parts";
import {
  FLOW_RANGES,
  FLOW_STEPS,
  type FlowRange,
  type FlowStepId,
  type FlowViewChannel,
} from "@/types/schemas/hub-flow";
import { needHref } from "../hubQueries";
import { SANDBOX_LABEL, SANDBOX_TITLE } from "../hubStatus";
import { Delta } from "../viz/Delta";
import { fmtCount } from "../viz/format";
import { CHANNEL_OPTIONS, pct, STEP_LABELS, type ViewStep } from "./flowView";
import {
  conversionInto,
  dropPair,
  dropText,
  fromStage,
  shortUnit,
  STAGE_UNIT,
  UNIT_LABEL,
  type StageUnit,
} from "./stageModel";

// Seenly growth hub, Flow (fork feature, see FORK-CHANGES.md): the eight
// stages from found to paying as horizontal bars, one under another. Each
// bar has its number, the change against the range before, the share that
// moved on into it and a faint ghost for what dropped from the stage
// before in the same unit. A line marks where the unit changes (pages,
// impressions, visits, people); a stage without its source stays in place,
// hatched, with its fix. Clicking a stage opens its drawer.

/** Bars scale to the biggest number of their unit. */
function unitMax(steps: ViewStep[]): Record<StageUnit, number> {
  const max: Record<StageUnit, number> = {
    pages: 0,
    impressions: 0,
    visits: 0,
    people: 0,
  };
  for (const step of steps) {
    const unit = STAGE_UNIT[step.id];
    if (!step.empty) max[unit] = Math.max(max[unit], step.value ?? 0);
  }
  return max;
}

const width = (value: number, max: number) =>
  max > 0 ? `${Math.max(0, Math.min(100, (value / max) * 100))}%` : "0%";

function Separator({ unit, first }: { unit: StageUnit; first: boolean }) {
  return (
    <li className="o-flw-sep">
      <span>{UNIT_LABEL[unit]}</span>
      {first ? null : (
        <InfoTip label={`About the shares into ${UNIT_LABEL[unit]}`}>
          The stages above and below this line count different things, so the
          share across it is a ratio, not tracked users.
        </InfoTip>
      )}
    </li>
  );
}

function StageRow({
  projectId,
  steps,
  index,
  max,
  drop,
  onOpen,
}: {
  projectId: string;
  steps: ViewStep[];
  index: number;
  max: Record<StageUnit, number>;
  drop: ViewStep | null;
  onOpen: (id: FlowStepId) => void;
}) {
  const step = steps[index];
  if (!step) return null;
  const unit = STAGE_UNIT[step.id];
  const from = fromStage(steps, index);
  const ghost =
    from &&
    !from.empty &&
    STAGE_UNIT[from.id] === unit &&
    (from.value ?? 0) > (step.value ?? 0)
      ? (from.value ?? 0)
      : 0;
  const into = index > 0 ? conversionInto(steps, index) : null;
  const afterDrop = drop !== null && into?.from === drop.id;
  const { empty } = step;
  return (
    <li
      className="o-flw-row"
      data-empty={empty ? "" : undefined}
      data-dim={step.split ? undefined : ""}
    >
      <button
        type="button"
        className="o-flw-hit"
        aria-label={`${step.label}: open details`}
        onClick={() => onOpen(step.id)}
      />
      <span className="o-flw-name">
        <span>{step.label}</span>
        {step.fallback ? (
          <span className="o-badge o-flow-badge" data-tone="info">
            Fallback
          </span>
        ) : null}
        {step.testData ? (
          <span
            className="o-badge o-flow-badge"
            data-tone="warn"
            title={`${SANDBOX_LABEL}: ${SANDBOX_TITLE}`}
          >
            Test
          </span>
        ) : null}
        {step.split ? null : (
          <span className="o-flw-all" title="Not split by channel">
            All channels
          </span>
        )}
      </span>
      <span className="o-flw-track">
        {empty ? (
          <span className="o-flw-hatch">
            {empty.href ? (
              <Link
                to={needHref(projectId, empty.href)}
                className="o-flw-fix"
                title={empty.reason}
              >
                {empty.fix}
                <ArrowRightIcon aria-hidden />
              </Link>
            ) : (
              <span className="o-flw-wait" title={empty.reason}>
                {empty.fix}
              </span>
            )}
          </span>
        ) : (
          <>
            {ghost ? (
              <span
                className="o-flw-ghost"
                style={cssVars({ "--w": width(ghost, max[unit]) })}
              />
            ) : null}
            <span
              className="o-flw-bar"
              data-unit={unit}
              style={cssVars({ "--w": width(step.value ?? 0, max[unit]) })}
            />
          </>
        )}
      </span>
      <span
        className="o-flw-value"
        title={
          step.value !== null && !empty
            ? `${fmtInt(step.value)} ${step.unit}`
            : undefined
        }
      >
        {empty || step.value === null ? (
          <b className="o-nil">—</b>
        ) : (
          <b>{fmtCount(step.value)}</b>
        )}
        <small>{shortUnit(step)}</small>
      </span>
      <span className="o-flw-delta">
        {empty ? null : step.previous === null ? (
          <span className="o-flw-quiet">Today</span>
        ) : (
          <Delta
            delta={{
              current: step.value,
              previous: step.previous,
              better: "up",
              partial: step.partial,
            }}
          />
        )}
      </span>
      <span
        className="o-flw-conv"
        data-drop={afterDrop ? "" : undefined}
        title={
          into
            ? `${pct(into.share)} ${into.label}${into.previous !== null ? ` (${pct(into.previous)} before)` : ""}${into.ratio ? ". A ratio between units, not tracked users." : ""}`
            : undefined
        }
      >
        {index === 0 ? null : into ? (
          <>
            <span>→ {pct(into.share)}</span>
            {into.share <= 1 ? (
              <span className="o-flw-lost">↓ {pct(1 - into.share)}</span>
            ) : null}
          </>
        ) : (
          <span className="o-flw-quiet">—</span>
        )}
      </span>
    </li>
  );
}

function GhostRow({ id, first }: { id: FlowStepId; first: boolean }) {
  return (
    <li className="o-flw-row" aria-hidden>
      <span className="o-flw-name">{STEP_LABELS[id]}</span>
      <span className="o-flw-track">
        <Ghost width="40%" height={10} />
      </span>
      <span className="o-flw-value">
        <Ghost width={44} height={14} />
      </span>
      <span className="o-flw-delta" />
      <span className="o-flw-conv">
        {first ? null : <Ghost width={72} height={8} />}
      </span>
    </li>
  );
}

export function FlowStages({
  projectId,
  steps,
  drop,
  days,
  channel,
  onView,
}: {
  projectId: string;
  /** undefined while the first answer loads. */
  steps: ViewStep[] | undefined;
  drop: ViewStep | null;
  days: FlowRange;
  channel: FlowViewChannel;
  onView: (next: {
    days?: FlowRange;
    channel?: FlowViewChannel;
    step?: FlowStepId;
  }) => void;
}) {
  const max = steps ? unitMax(steps) : null;
  const [from, to] = drop ? dropPair(drop) : ["", ""];
  return (
    <Panel className="o-flw" labelledBy="hub-flow-title">
      <PanelHead
        id="hub-flow-title"
        title="From found to paying"
        actions={
          <span className="o-flw-controls">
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
                label: `${value}d`,
              }))}
            />
          </span>
        }
      />
      <p className="o-flw-drop">
        {!steps ? (
          <Ghost width="min(460px, 80%)" height={8} />
        ) : drop ? (
          <>
            <TrendDownIcon aria-hidden />
            <span>
              <b>
                Biggest drop: {from} → {to}
              </b>{" "}
              · {dropText(steps, drop)}
            </span>
          </>
        ) : (
          <span>No stage has a share to compare yet.</span>
        )}
      </p>
      <ol className="o-flw-list" aria-busy={steps ? undefined : true}>
        {FLOW_STEPS.map((id, index) => {
          const unit = STAGE_UNIT[id];
          const before = FLOW_STEPS[index - 1];
          const sep =
            !before || STAGE_UNIT[before] !== unit ? (
              <Separator unit={unit} first={!before} />
            ) : null;
          return (
            <Fragment key={id}>
              {sep}
              {steps && max ? (
                <StageRow
                  projectId={projectId}
                  steps={steps}
                  index={index}
                  max={max}
                  drop={drop}
                  onOpen={(step) => onView({ step })}
                />
              ) : (
                <GhostRow id={id} first={index === 0} />
              )}
            </Fragment>
          );
        })}
      </ol>
    </Panel>
  );
}
