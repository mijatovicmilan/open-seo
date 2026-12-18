import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  PageFrame,
  PageHead,
  Panel,
  PanelHead,
  Seg,
  btnClass,
  fmtInt,
} from "@/client/components/optic";
import { Ghost } from "../dashboard/parts";
import {
  ActivityBoard,
  Adoption,
  Activation,
  SourcesTable,
  Cohorts,
} from "./ActivityPanels";
import { useActivity, type Period } from "./activity";
import { ProductSetup } from "./ProductData";
import type { ActivitySnapshot } from "@/types/schemas/growth";
import { WebsiteActivity } from "./WebsiteActivity";

function Audience({ data }: { data: ActivitySnapshot }) {
  const [dimension, set] = useState<"platforms" | "versions" | "countries">(
    "platforms",
  );
  const rows = data[dimension];
  return (
    <Panel>
      <PanelHead
        title="Audience"
        actions={
          <Seg
            label="Break down activity"
            size="sm"
            value={dimension}
            onChange={set}
            options={[
              { value: "platforms", label: "Platform" },
              { value: "versions", label: "Version" },
              { value: "countries", label: "Country" },
            ]}
          />
        }
      />
      <div className="o-growth-table">
        <table>
          <thead>
            <tr>
              <th>Group</th>
              <th>Users</th>
              <th>Sessions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const label =
                "country" in row
                  ? row.country
                  : "appVersion" in row
                    ? row.platform + " " + row.appVersion
                    : row.platform;
              return (
                <tr key={label}>
                  <th>{label}</th>
                  <td>{fmtInt(row.users)}</td>
                  <td>{fmtInt(row.sessions)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="o-growth-note">
        A person can appear in more than one group.
      </p>
    </Panel>
  );
}

export function Engagement({
  projectId,
  retention = false,
}: {
  projectId: string;
  retention?: boolean;
}) {
  const [days, setDays] = useState<Period>(30);
  const { report, loading, remote, error, supported } = useActivity(
    projectId,
    days,
  );
  return (
    <PageFrame
      head={
        <PageHead
          title={retention ? "Retention" : "Engagement"}
          description={
            report
              ? (remote ? "Weight Tracker" : "Imported report") +
                " · " +
                report.periodDays +
                " days through " +
                report.generatedAt.slice(0, 10) +
                " UTC"
              : retention
                ? "How many people return after signing up?"
                : "Which actions do visitors and app users take?"
          }
          actions={
            remote ? (
              <Seg
                label="Report period"
                value={days}
                onChange={setDays}
                options={([7, 30, 90] as const).map((value) => ({
                  value,
                  label: value + " days",
                }))}
              />
            ) : report ? (
              <Link
                to="/p/$projectId/sources"
                params={{ projectId }}
                className={btnClass("secondary", "sm")}
              >
                Data sources
              </Link>
            ) : null
          }
        />
      }
    >
      {loading ? (
        <Panel>
          <div className="o-growth-body">
            <Ghost width="100%" height={136} />
          </div>
        </Panel>
      ) : report ? (
        <>
          {error ? <p role="alert">{error} Showing the saved report.</p> : null}
          {retention ? (
            <Cohorts data={report} />
          ) : (
            <>
              <ActivityBoard data={report} />
              <div className="o-viz-grid">
                <Activation data={report} />
                <Adoption data={report} />
              </div>
              <Audience data={report} />
            </>
          )}
          <SourcesTable data={report} />
        </>
      ) : retention ? (
        <ProductSetup projectId={projectId} retention />
      ) : null}
      {!retention && !loading ? (
        <>
          <WebsiteActivity projectId={projectId}>
            {supported && !report ? (
              <ProductSetup projectId={projectId} />
            ) : null}
          </WebsiteActivity>
        </>
      ) : null}
    </PageFrame>
  );
}
