import { ChartLineUpIcon } from "@phosphor-icons/react";
import {
  DashPanel,
  Ghost,
  PanelError,
} from "@/client/features/dashboard/parts";
import { CHANGE_RULE } from "../flow/flowView";
import { SANDBOX_LABEL, SANDBOX_TITLE } from "../hubStatus";
import type { Kpi } from "./overviewModel";
import { Delta, GapFix } from "./overviewParts";

// Seenly growth hub, dashboard overview (fork feature, see
// FORK-CHANGES.md): the headline numbers across every source, each with
// its change against the 28 days before and where it comes from. A number
// a source cannot give yet says why, with the fix.

const icon = <ChartLineUpIcon className="o-dash-src-ic" aria-hidden />;

/** The row's eight cells, also while they load. */
export const KPI_COUNT = 8;

function Tile({ projectId, kpi }: { projectId: string; kpi: Kpi }) {
  return (
    <div className="o-hub-kpi">
      <dt>
        <span className="truncate">{kpi.label}</span>
      </dt>
      <dd className="o-hub-kpi-v">
        {kpi.value === null ? (
          <span className="o-v o-nil">–</span>
        ) : (
          <>
            <span className="o-v">{kpi.value}</span>
            <Delta change={kpi.change} />
          </>
        )}
      </dd>
      {kpi.empty ? (
        <>
          <dd className="o-hub-line o-hub-wrap-line">{kpi.empty.reason}</dd>
          <dd className="o-hub-line o-hub-wrap-line o-hub-fix">
            <GapFix projectId={projectId} gap={kpi.empty} />
          </dd>
        </>
      ) : (
        <>
          <dd className="o-hub-line o-hub-wrap-line">{kpi.detail ?? " "}</dd>
          <dd className="o-hub-line o-hub-wrap-line o-hub-src">
            {kpi.source ? `From ${kpi.source}` : " "}
            {kpi.testData ? (
              <span
                className="o-ws-status ml-2 align-middle"
                data-tone="warn"
                title={SANDBOX_TITLE}
              >
                {SANDBOX_LABEL}
              </span>
            ) : null}
          </dd>
        </>
      )}
    </div>
  );
}

function GhostTile() {
  return (
    <div className="o-hub-kpi" aria-hidden>
      <dt>
        <Ghost width={88} height={6} />
      </dt>
      <dd className="o-hub-kpi-v o-hub-ghost-line">
        <Ghost width={64} height={16} />
      </dd>
      <dd className="o-hub-line o-hub-wrap-line o-hub-ghost-line">
        <Ghost width={120} height={6} />
      </dd>
      <dd className="o-hub-line o-hub-wrap-line o-hub-ghost-line">
        <Ghost width={72} height={6} />
      </dd>
    </div>
  );
}

export function KpiPanel({
  projectId,
  kpis,
  partial,
  error,
  onRetry,
  retrying,
}: {
  projectId: string;
  /** Null while loading; a tile is null while its own number loads. */
  kpis: (Kpi | null)[] | null;
  /** The sources whose data starts inside the previous range ("Crawler
   *  data starts Nov 15"); null while loading. */
  partial: string[] | null;
  error: unknown;
  onRetry: () => void;
  retrying: boolean;
}) {
  return (
    <DashPanel
      id="hub-kpis"
      title="Last 28 days"
      icon={icon}
      className="o-hub-cq"
      wide
    >
      {error && !kpis ? (
        <PanelError
          title="Couldn't load the numbers"
          error={error}
          onRetry={onRetry}
          retrying={retrying}
        />
      ) : (
        <>
          <dl className="o-hub-kpis" aria-busy={kpis ? undefined : true}>
            {Array.from({ length: KPI_COUNT }, (_, index) => {
              const kpi = kpis?.[index];
              return kpi ? (
                <Tile key={kpi.id} projectId={projectId} kpi={kpi} />
              ) : (
                <GhostTile key={index} />
              );
            })}
          </dl>
          <p className="o-hub-foot">
            {partial === null ? (
              <Ghost width={280} height={6} />
            ) : (
              `Changes compare with the 28 days before: ${CHANGE_RULE}.${
                partial.length > 0
                  ? ` Grey ones compare with a range that is only partly covered. ${partial.join(" · ")}.`
                  : ""
              }`
            )}
          </p>
        </>
      )}
    </DashPanel>
  );
}
