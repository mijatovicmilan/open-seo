import { Link } from "@tanstack/react-router";
import {
  ArrowClockwiseIcon,
  CheckCircleIcon,
  CircleDashedIcon,
  ClockIcon,
  HeartbeatIcon,
  PlusCircleIcon,
} from "@phosphor-icons/react";
import { Btn, fmtInt, SectionMessage } from "@/client/components/optic";
import {
  DashPanel,
  Ghost,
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

// Seenly growth hub, dashboard overview (fork feature, see
// FORK-CHANGES.md): how complete the data is. What is missing to see the
// whole flow, each with where to fix it, then every source with its
// status: connected and fresh, stale, failing with its message, or not
// connected with what it would add.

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

const TONE: Record<HealthStatus, "ok" | "warn" | "bad" | undefined> = {
  failing: "bad",
  setup: "warn",
  stale: "warn",
  waiting: undefined,
  ok: "ok",
  off: undefined,
};

const ACTION: Record<HealthStatus, string> = {
  failing: "Fix",
  setup: "Set up",
  stale: "",
  waiting: "",
  ok: "",
  off: "Connect",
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
    <ul className="o-hub-todo" aria-label="What is missing">
      {items.map((item) => {
        const Icon = KIND_ICON[item.kind];
        return (
          <li key={item.key}>
            <span
              className="o-hub-todo-ic"
              data-kind={item.kind}
              title={KIND_LABEL[item.kind]}
            >
              <Icon aria-hidden />
              <span className="o-sr">{KIND_LABEL[item.kind]}</span>
            </span>
            <div className="min-w-0">
              <h3>{item.title}</h3>
              <p>{item.detail}</p>
            </div>
            {item.href ? (
              <Link
                to={needHref(projectId, item.href)}
                className="o-btn o-btn-quiet o-sm"
              >
                {item.kind === "optional" ? "Connect" : "Open"}
              </Link>
            ) : null}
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

function Sources({
  projectId,
  rows,
}: {
  projectId: string;
  rows: SourceHealth[];
}) {
  return (
    <ul className="o-hub-sources" aria-label="Sources">
      {rows.map((row) => (
        <li key={row.id} className="o-hub-source">
          <span className="o-hub-source-name">
            <span>{row.label}</span>
            <span className="o-ws-status" data-tone={TONE[row.status]}>
              {HEALTH_LABEL[row.status]}
            </span>
            {row.testData ? (
              <span
                className="o-ws-status"
                data-tone="warn"
                title={SANDBOX_TITLE}
              >
                {SANDBOX_LABEL}
              </span>
            ) : null}
          </span>
          <span className="o-hub-line o-hub-wrap-line">{row.text}</span>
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

function GhostBody() {
  return (
    <div aria-hidden>
      <ul className="o-hub-todo">
        {[56, 44, 64].map((width) => (
          <li key={width}>
            <span />
            <div className="min-w-0">
              <h3 className="flex h-5 items-center">
                <Ghost width={`${width}%`} />
              </h3>
              <p className="flex h-4 items-center">
                <Ghost width={`${width + 20}%`} height={6} />
              </p>
            </div>
          </li>
        ))}
      </ul>
      <h3 className="o-hub-sub px-(--o-pad)">Sources</h3>
      <ul className="o-hub-sources">
        {[0, 1, 2, 3].map((index) => (
          <li key={index} className="o-hub-source">
            <span className="o-hub-source-name">
              <Ghost width={96} />
            </span>
            <span className="o-hub-line o-hub-ghost-line">
              <Ghost width="70%" height={6} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DataHealthPanel({
  projectId,
  checklist,
  sources,
  error,
  onRetry,
  retrying,
}: {
  projectId: string;
  /** Null while the flow loads, or when it failed (the sources still show). */
  checklist: ChecklistItem[] | null;
  /** Null while loading. */
  sources: SourceHealth[] | null;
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
        <GhostBody />
      ) : (
        <>
          {checklist ? (
            <Checklist projectId={projectId} items={checklist} />
          ) : null}
          <h3 className="o-hub-sub px-(--o-pad)">Sources</h3>
          <Sources projectId={projectId} rows={sources} />
        </>
      )}
    </DashPanel>
  );
}
