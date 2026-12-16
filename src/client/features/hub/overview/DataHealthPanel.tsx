import { Link } from "@tanstack/react-router";
import {
  ArrowClockwiseIcon,
  CheckCircleIcon,
  CircleDashedIcon,
  ClockIcon,
  HeartbeatIcon,
  PlusCircleIcon,
} from "@phosphor-icons/react";
import {
  Btn,
  cssVars,
  fmtInt,
  SectionMessage,
} from "@/client/components/optic";
import {
  DashPanel,
  Ghost,
  InfoTip,
  PanelError,
  PanelLink,
} from "@/client/features/dashboard/parts";
import { needHref, useRefreshSource, type HubSource } from "../hubQueries";
import { SANDBOX_LABEL, SANDBOX_TITLE } from "../hubStatus";
import {
  HEALTH_LABEL,
  type ChecklistItem,
  type HealthStatus,
  type SourceHealth,
} from "./overviewHealth";
import { ServiceMark } from "../ServiceIcon";

// Seenly growth hub, dashboard overview (fork feature, see
// FORK-CHANGES.md): how complete the data is. What is missing to see the
// whole flow, one line each with where to fix it, then every source as a
// status dot, its name and when it synced; the long words (the failure,
// what an unconnected source adds) sit in the row's title or its (i).

const icon = <HeartbeatIcon className="o-dash-src-ic" aria-hidden />;

const KIND_ICON = {
  todo: CircleDashedIcon,
  waiting: ClockIcon,
  optional: PlusCircleIcon,
} as const;

const KIND_LABEL = {
  todo: "To do",
  waiting: "Waiting",
  optional: "Optional",
} as const;

const ACTION: Record<HealthStatus, string> = {
  failing: "Fix",
  setup: "Set up",
  stale: "",
  waiting: "",
  ok: "",
  off: "Connect",
};

const TONE_COLOR: Record<HealthStatus, string> = {
  failing: "var(--o-bad)",
  setup: "var(--o-warn)",
  stale: "var(--o-warn)",
  waiting: "var(--o-ink-3)",
  ok: "var(--o-good)",
  off: "var(--o-ink-3)",
};

function Checklist({
  projectId,
  items,
}: {
  projectId: string;
  items: ChecklistItem[];
}) {
  if (items.length === 0) {
    return (
      <SectionMessage
        icon={CheckCircleIcon}
        tone="ok"
        title="Every step of the flow has its data"
        compact
        divider
      />
    );
  }
  return (
    <ul className="o-ovw-todo" aria-label="What is missing">
      {items.map((item) => {
        const Icon = KIND_ICON[item.kind];
        return (
          <li key={item.key} data-kind={item.kind}>
            <Icon aria-hidden />
            <span className="o-sr">{KIND_LABEL[item.kind]}</span>
            <span className="o-ovw-todo-title" title={item.detail}>
              {item.title}
            </span>
            <InfoTip label={`About ${item.title}`}>{item.detail}</InfoTip>
            <span className="o-grow" />
            {item.href ? (
              <Link
                to={needHref(projectId, item.href)}
                className="o-btn o-btn-quiet o-sm"
              >
                {item.kind === "optional" ? "Connect" : "Open"}
              </Link>
            ) : (
              <span className="o-ovw-todo-wait">{KIND_LABEL[item.kind]}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Refresh now, as in the Sources list: runs the connector at once. */
function RefreshButton({
  projectId,
  id,
  row,
}: {
  projectId: string;
  id: HubSource["id"];
  row: SourceHealth;
}) {
  const refresh = useRefreshSource(projectId, { id, label: row.label });
  return (
    <Btn
      size="sm"
      variant="quiet"
      pending={refresh.isPending}
      icon={<ArrowClockwiseIcon aria-hidden />}
      aria-label={`Refresh ${row.label} now`}
      onClick={() => refresh.mutate()}
    >
      Refresh
    </Btn>
  );
}

function SourceAction({
  projectId,
  row,
}: {
  projectId: string;
  row: SourceHealth;
}) {
  if (row.status === "stale" && row.refresh) {
    return <RefreshButton projectId={projectId} id={row.refresh} row={row} />;
  }
  const action = row.status === "stale" ? "Open" : ACTION[row.status];
  if (!row.href || !action) return null;
  return (
    <Link
      to={needHref(projectId, row.href)}
      className="o-btn o-btn-quiet o-sm"
      aria-label={`${action} ${row.label}`}
    >
      {action}
    </Link>
  );
}

/** "Synced 15 hours ago" for a source that synced, its status otherwise. */
function shortStatus(row: SourceHealth): string {
  if (row.status === "ok" || row.status === "stale") {
    const synced = row.text.split(" · ")[0] ?? "";
    return row.status === "stale" ? `Stale · ${synced}` : synced;
  }
  return HEALTH_LABEL[row.status];
}

function Sources({
  projectId,
  rows,
  newErrors,
}: {
  projectId: string;
  rows: SourceHealth[];
  newErrors: number | null;
}) {
  return (
    <ul className="o-ovw-sources" aria-label="Sources">
      {rows.map((row) => (
        <li key={row.id} data-status={row.status}>
          <i
            className="o-dot"
            style={cssVars({ "--c": TONE_COLOR[row.status] })}
            aria-hidden
          />
          <ServiceMark id={row.id} className="o-svc-mark o-ovw-src-mark" />
          <span className="o-ovw-src-name">{row.label}</span>
          {row.testData ? (
            <span
              className="o-ws-status"
              data-tone="warn"
              title={SANDBOX_TITLE}
            >
              {SANDBOX_LABEL}
            </span>
          ) : null}
          <span className="o-ovw-src-status" title={row.text}>
            {shortStatus(row)}
          </span>
          {row.id === "sentry" && newErrors !== null && row.status !== "off" ? (
            <Link
              to="/p/$projectId/quality"
              params={{ projectId }}
              className="o-ovw-src-errors"
              title="Sentry issues first seen in the last 28 days"
            >
              {fmtInt(newErrors)} new {newErrors === 1 ? "error" : "errors"}
            </Link>
          ) : null}
          {row.status === "failing" || row.status === "setup" ? (
            <InfoTip label={`About ${row.label}`}>{row.text}</InfoTip>
          ) : null}
          <span className="o-grow" />
          <SourceAction projectId={projectId} row={row} />
        </li>
      ))}
    </ul>
  );
}

function summary(rows: SourceHealth[]): string {
  const count = (status: HealthStatus) =>
    rows.filter((row) => row.status === status).length;
  const parts = [
    `${fmtInt(count("ok") + count("stale"))} connected`,
    count("failing") ? `${fmtInt(count("failing"))} failing` : null,
    count("setup") ? `${fmtInt(count("setup"))} need setup` : null,
    count("waiting") ? `${fmtInt(count("waiting"))} waiting` : null,
    `${fmtInt(count("off"))} not connected`,
  ];
  return parts.filter(Boolean).join(" · ");
}

/** The panel's shape while it loads: as many source rows as will come
 *  (the catalogue's size until the sources land), so nothing below
 *  moves when they do. */
function GhostBody({ rows }: { rows: number }) {
  return (
    <div aria-hidden>
      <ul className="o-ovw-todo">
        {[56, 44, 64, 48].map((width) => (
          <li key={width}>
            <Ghost width={`${width}%`} height={8} />
          </li>
        ))}
      </ul>
      <h3 className="o-hub-sub px-(--o-pad)">Sources</h3>
      <ul className="o-ovw-sources">
        {Array.from({ length: rows }, (_, index) => (
          <li key={index}>
            <Ghost width={`${40 + (index % 3) * 10}%`} height={8} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The sources a project usually lists, for the first ghost. */
const TYPICAL_SOURCE_ROWS = 18;

export function DataHealthPanel({
  projectId,
  checklist,
  sources,
  newErrors,
  ghostRows = TYPICAL_SOURCE_ROWS,
  error,
  onRetry,
  retrying,
}: {
  projectId: string;
  /** Null while the flow loads, or when it failed (the sources still show). */
  checklist: ChecklistItem[] | null;
  /** Null while loading. */
  sources: SourceHealth[] | null;
  /** Sentry's new issues in the range, shown on its row; null while
   *  loading or unknown. */
  newErrors: number | null;
  /** Source rows the ghost holds while loading. */
  ghostRows?: number;
  error: unknown;
  onRetry: () => void;
  retrying: boolean;
}) {
  return (
    <DashPanel
      id="hub-health"
      title="Data health"
      icon={icon}
      meta={sources ? summary(sources) : undefined}
      action={
        projectId ? (
          <PanelLink
            to="/p/$projectId/settings/integrations"
            params={{ projectId }}
          >
            Integrations
          </PanelLink>
        ) : undefined
      }
      className="o-hub-cq"
      wide
    >
      {error && !sources ? (
        <PanelError
          title="Couldn't load the sources"
          error={error}
          onRetry={onRetry}
          retrying={retrying}
        />
      ) : !sources ? (
        <GhostBody rows={ghostRows} />
      ) : (
        <>
          {checklist ? (
            <Checklist projectId={projectId} items={checklist} />
          ) : null}
          <h3 className="o-hub-sub px-(--o-pad)">Sources</h3>
          <Sources projectId={projectId} rows={sources} newErrors={newErrors} />
        </>
      )}
    </DashPanel>
  );
}
