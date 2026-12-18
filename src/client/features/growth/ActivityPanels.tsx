import { useState } from "react";
import {
  Panel,
  PanelHead,
  Seg,
  cssVars,
  fmtInt,
} from "@/client/components/optic";
import { fmtPercent } from "../hub/viz/format";
import { KpiBoard, type KpiTile } from "../hub/viz/KpiBoard";
import { shortDay } from "../hub/discovery/discoveryQueries";
import type { ActivitySnapshot } from "@/types/schemas/growth";
import { rate } from "./measurements";

type Report = { data: ActivitySnapshot };
export function ActivityBoard({ data }: Report) {
  const metrics = [
    [
      "activeUsers",
      "Active users",
      data.activeUsers.period,
      data.previous?.activeUsers,
    ],
    [
      "newUsers",
      "New accounts",
      data.totals.newAccounts,
      data.previous?.newAccounts,
    ],
    [
      "sessions",
      "Sessions",
      data.daily.reduce((sum, d) => sum + d.sessions, 0),
      undefined,
    ],
    [
      "weights",
      "Manual logs",
      data.totals.weightsLogged,
      data.previous?.weightsLogged,
    ],
  ] as const;
  const tiles = metrics.map(([key, label, value, previous], i): KpiTile => {
    const color = "var(--o-chart-" + (i + 1) + ")";
    return {
      id: key,
      label,
      value,
      color,
      info:
        key === "activeUsers"
          ? "Unique people opening the app in the period. Each point shows the daily count."
          : undefined,
      delta:
        previous != null
          ? { current: value, previous, better: "up" }
          : undefined,
      spark: data.daily.map((d) => d[key]),
      trend: {
        series: [{ key, label, color }],
        points: data.daily.map((d) => ({
          date: d.date,
          values: { [key]: d[key] },
          partial: d.date === data.generatedAt.slice(0, 10),
        })),
      },
    };
  });
  return (
    <KpiBoard
      tiles={tiles}
      compareText={"vs previous " + data.periodDays + " days"}
      chartHeight={204}
    />
  );
}

const stepLabels: Record<string, string> = {
  registered: "Signed up",
  onboarded: "Finished onboarding",
  first_manual_weight: "Logged manually",
  returned_after_7_days: "Returned after 7 days",
  created: "Created a goal",
  invited: "Sent an invitation",
  joined: "Member joined",
  started: "Started",
  finished: "Finished",
};
export function Counts({
  rows,
}: {
  rows: { key: string; count: number; eligible: number; label?: string }[];
}) {
  return (
    <ol className="o-growth-counts">
      {rows.map((row) => {
        const fraction = rate(row.count, row.eligible);
        return (
          <li key={row.key}>
            <div className="o-growth-row">
              <span>
                {row.label ??
                  stepLabels[row.key] ??
                  row.key.replaceAll("_", " ")}
              </span>
              <span>
                {fmtInt(row.count)} <small>of {fmtInt(row.eligible)}</small>{" "}
                <b>{fmtPercent(fraction)}</b>
              </span>
            </div>
            <div className="o-growth-track">
              <i
                style={{ width: Math.min(100, (fraction ?? 0) * 100) + "%" }}
              />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function Activation({ data }: Report) {
  const [tab, setTab] = useState<"signup" | "shared">("signup");
  return (
    <Panel>
      <PanelHead
        title="App funnels"
        actions={
          <Seg
            label="App funnel"
            size="sm"
            value={tab}
            onChange={setTab}
            options={[
              { value: "signup", label: "Signup" },
              { value: "shared", label: "Shared goals" },
            ]}
          />
        }
      />
      <Counts
        rows={tab === "signup" ? data.funnel.steps : data.sharedGoals.funnel}
      />
      <p className="o-growth-note">
        {tab === "signup"
          ? "Each step uses eligible accounts. Returns count people opening the app at least seven days after signup."
          : "Each step counts goals. Only goals whose end date has passed qualify for completion."}
      </p>
    </Panel>
  );
}

export function Adoption({ data }: Report) {
  const a = data.adoption;
  return (
    <Panel>
      <PanelHead title="Feature adoption" />
      <Counts
        rows={[
          {
            key: "loggedThisWeek",
            count: a.loggedThisWeek,
            label: "Logged in the last week",
          },
          { key: "reminders", count: a.reminders, label: "Reminders enabled" },
          { key: "goal", count: a.goal, label: "Running goal" },
          {
            key: "sharedGoal",
            count: a.sharedGoal,
            label: "Active shared goal",
          },
        ].map((row) => ({ ...row, eligible: a.users }))}
      />
      <p className="o-growth-note">
        Among all accounts that finished onboarding, as of the report date.
      </p>
    </Panel>
  );
}

export function SourcesTable({ data }: Report) {
  if (!data.sources.length) return null;
  return (
    <Panel>
      <PanelHead
        title={
          "App signups · " +
          data.periodDays +
          " days through " +
          data.generatedAt.slice(0, 10)
        }
      />
      <div className="o-growth-table">
        <table>
          <thead>
            <tr>
              <th>Source</th>
              <th>Signups</th>
              <th>Logged</th>
              <th>Week 1</th>
            </tr>
          </thead>
          <tbody>
            {data.sources.map((row) => (
              <tr key={JSON.stringify([row.source, row.platform])}>
                <th>{row.source ?? row.platform ?? "Unknown"}</th>
                <td>{fmtInt(row.people)}</td>
                <td>{fmtInt(row.logged)}</td>
                <td>
                  {fmtPercent(rate(row.weekOne.retained, row.weekOne.eligible))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="o-growth-note">
        First campaign source or signup platform. Week 1 counts eligible
        accounts returning on days 7–13.
      </p>
    </Panel>
  );
}

export function Cohorts({ data }: Report) {
  const retention = data.retention;
  return (
    <>
      <Panel>
        <PanelHead title="Returning users" />
        <Counts
          rows={retention.summary.map((row) => ({
            key: String(row.week),
            label: "Week " + row.week,
            count: row.retained,
            eligible: row.eligible,
          }))}
        />
        <p className="o-growth-note">
          Each week counts an app open within that seven-day window. Only
          accounts old enough to complete the window are eligible.
        </p>
      </Panel>
      <Panel>
        <PanelHead title="Signup cohorts" />
        <div className="o-growth-table">
          <table>
            <thead>
              <tr>
                <th>Week of</th>
                <th>Joined</th>
                {retention.summary.map((w) => (
                  <th key={w.week}>W{w.week}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {retention.cohorts.map((row) => (
                <tr key={row.weekStart}>
                  <th title={row.weekStart}>{shortDay(row.weekStart)}</th>
                  <td>{fmtInt(row.size)}</td>
                  {row.weeks.map((cell) => {
                    const fraction = rate(cell.retained, cell.eligible);
                    return (
                      <td key={cell.week}>
                        <span
                          className="o-growth-cell"
                          style={cssVars({
                            "--strength":
                              (fraction == null ? 0 : 6 + fraction * 38) + "%",
                          })}
                          title={
                            cell.retained + " of " + cell.eligible + " eligible"
                          }
                        >
                          {fmtPercent(fraction)}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="o-growth-note">
          A dash means no eligible users yet. Week 1 starts seven days after
          signup.
        </p>
      </Panel>
    </>
  );
}
