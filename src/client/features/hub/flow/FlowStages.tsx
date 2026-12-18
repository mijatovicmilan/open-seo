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
  type Conversion,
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
// stages from found to paying, one under another, grouped by what they
// count (pages, impressions, visits, people). Bars compare stages within a
// group only: its first stage is the base, a thin line under its number,
// and each stage after it is a bar of its share of that base, with a faint
// ghost for what dropped from the stage before. A share across groups is
// a ratio between different units, shown grey. A stage without its source
// stays in place, hatched, with its fix. Clicking a stage opens its drawer.

/** The stage a bar is measured against: the first stage with a number in
 *  its unit's section (Found, Shown, Visited, Signed up). Store sits beside
 *  the path, so it is its own. A bar never compares across units: 2
 *  accounts are not 52 pages. */
function scaleOf(steps: ViewStep[], index: number): ViewStep | null {
  const step = steps[index];
  if (!step || step.id === "store") return step ?? null;
  const unit = STAGE_UNIT[step.id];
  return (
    steps.find(
      (entry) =>
        STAGE_UNIT[entry.id] === unit &&
        entry.id !== "store" &&
        !entry.empty &&
        entry.value !== null,
    ) ?? null
  );
}

const KEY_EVENTS_NOTE = "No click IDs yet, so key events stand in for clicks.";

const RATIO_NOTE =
  "Ratio between different units, not people moving on: not a share of the number beside it.";

const width = (value: number, max: number) =>
  max > 0 ? `${Math.max(0, Math.min(100, (value / max) * 100))}%` : "0%";

function Separator({ unit, first }: { unit: StageUnit; first: boolean }) {
  return (
    <li className="o-flw-sep">
      <span>{UNIT_LABEL[unit]}</span>
      <InfoTip label={`About the ${UNIT_LABEL[unit]} section`}>
        Bars compare stages in this section only. Its first stage is the base
        (the thin line); each stage after it is a bar of its share of that base,
        with what dropped from the stage before faint.
        {first
          ? null
          : " The grey share beside its first stage is a ratio between different units, not people moving on."}
      </InfoTip>
    </li>
  );
}

function ConversionCell({ into, drop }: { into: Conversion; drop: boolean }) {
  const title = `${pct(into.share)} ${into.label}${into.previous !== null ? ` (${pct(into.previous)} before)` : ""}`;
  if (into.ratio) {
    return (
      <span className="o-flw-conv" data-ratio="" title={title}>
        <span>{pct(into.share)}</span>
        <InfoTip label="About this ratio">
          {RATIO_NOTE} {title}.
        </InfoTip>
      </span>
    );
  }
  return (
    <span
      className="o-flw-conv"
      data-drop={drop ? "" : undefined}
      title={title}
    >
      <span>→ {pct(into.share)}</span>
      {into.share <= 1 ? (
        <span className="o-flw-lost">↓ {pct(1 - into.share)}</span>
      ) : null}
    </span>
  );
}

function StageRow({
  projectId,
  steps,
  index,
  drop,
  onOpen,
}: {
  projectId: string;
  steps: ViewStep[];
  index: number;
  drop: ViewStep | null;
  onOpen: (id: FlowStepId) => void;
}) {
  const step = steps[index];
  if (!step) return null;
  const unit = STAGE_UNIT[step.id];
  const scale = scaleOf(steps, index);
  const max = scale?.value ?? 0;
  const isBase = scale === step;
  const from = fromStage(steps, index);
  const ghost =
    !isBase &&
    from &&
    !from.empty &&
    STAGE_UNIT[from.id] === unit &&
    (from.value ?? 0) > (step.value ?? 0)
      ? (from.value ?? 0)
      : 0;
  const into = index > 0 ? conversionInto(steps, index) : null;
  const { empty } = step;
  return (
    <li
      className="o-flw-row"
      data-unit={unit}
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
          <span
            className="o-badge o-flow-badge"
            data-tone="info"
            title={KEY_EVENTS_NOTE}
          >
            Key events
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
        ) : isBase ? (
          <span
            className="o-flw-base"
            title="The base the bars below compare to"
          />
        ) : (
          <>
            {ghost ? (
              <span
                className="o-flw-ghost"
                style={cssVars({ "--w": width(ghost, max) })}
              />
            ) : null}
            <span
              className="o-flw-bar"
              style={cssVars({ "--w": width(step.value ?? 0, max) })}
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
      {index === 0 ? (
        <span className="o-flw-conv" />
      ) : into ? (
        <ConversionCell
          into={into}
          drop={drop !== null && into.from === drop.id}
        />
      ) : (
        <span className="o-flw-conv">
          <span className="o-flw-quiet">—</span>
        </span>
      )}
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
  const compact = channel === "all" && steps?.some((step) => !step.empty);
  const visible = FLOW_STEPS.filter(
    (_, index) => !compact || !steps?.[index]?.empty,
  );
  const [from, to] = drop ? dropPair(drop) : ["", ""];
  return (
    <Panel className="o-flw" labelledBy="hub-flow-title">
      <PanelHead
        id="hub-flow-title"
        title="Totals by stage"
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
                label: `${value} days`,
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
        {visible.map((id, position) => {
          const index = FLOW_STEPS.indexOf(id);
          const unit = STAGE_UNIT[id];
          const before = visible[position - 1];
          const sep =
            !before || STAGE_UNIT[before] !== unit ? (
              <Separator unit={unit} first={!before} />
            ) : null;
          return (
            <Fragment key={id}>
              {sep}
              {steps ? (
                <StageRow
                  projectId={projectId}
                  steps={steps}
                  index={index}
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
