import { sort } from "remeda";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDownRightIcon,
  ArrowUpRightIcon,
  CaretRightIcon,
  TargetIcon,
} from "@phosphor-icons/react";
import { Panel, PanelHead, fmtInt, cssVars } from "@/client/components/optic";
import { hubSourcesOptions } from "../hub/hubQueries";
import {
  trafficOverviewOptions,
  type TrafficOverview,
} from "../hub/traffic/trafficQueries";
import { previousIsPartial } from "../hub/traffic/trafficModel";
import { channelLabel, channelColor } from "../hub/viz/channels";
import { fmtShare } from "../hub/viz/format";
import type { FlowRange } from "@/types/schemas/hub-flow";
import { useActivity } from "./activity";

function Channels({
  projectId,
  data,
  days,
  showSignups,
}: {
  projectId: string;
  data: TrafficOverview;
  days: FlowRange;
  showSignups: boolean;
}) {
  const rows = data.channels.filter((row) => row.sessions > 0).slice(0, 6);
  if (!rows.length) return null;
  const totals = data.signups;
  const credited = totals.matched;
  const showCredit = showSignups && totals.clicks > 0;
  return (
    <Panel>
      <PanelHead
        title="Acquisition"
        actions={
          <Link
            to="/p/$projectId/traffic"
            params={{ projectId }}
            search={{ days }}
            className="o-growth-link"
          >
            All channels <CaretRightIcon aria-hidden />
          </Link>
        }
      />
      <div className="o-growth-table">
        <table>
          <thead>
            <tr>
              <th>Channel</th>
              <th>Visits</th>
              {showCredit ? (
                <>
                  <th>Clicks</th>
                  <th>Signups</th>
                </>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const attribution = totals.byChannel.find(
                (item) => item.key === row.channel,
              );
              return (
                <tr key={row.channel}>
                  <th>
                    <Link
                      className="o-growth-channel"
                      to="/p/$projectId/traffic"
                      params={{ projectId }}
                      search={{
                        days,
                        f: "channel:" + encodeURIComponent(row.channel),
                      }}
                    >
                      <i
                        className="o-dot"
                        style={cssVars({ "--c": channelColor(row.channel) })}
                      />
                      {channelLabel(row.channel)}
                    </Link>
                  </th>
                  <td>{fmtInt(row.sessions)}</td>
                  {showCredit ? (
                    <>
                      <td>{fmtInt(attribution?.clicks ?? 0)}</td>
                      <td>{fmtInt(attribution?.signups ?? 0)}</td>
                    </>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {showSignups && totals.signups > 0 ? (
        <p className="o-growth-note">
          {fmtShare(credited, totals.signups)} of {fmtInt(totals.signups)}{" "}
          signups matched a click within seven days.{" "}
          {fmtInt(totals.signups - credited)} unmatched.
        </p>
      ) : null}
    </Panel>
  );
}

function biggestChange(data: TrafficOverview | undefined) {
  if (!data || previousIsPartial(data)) return;
  const changed = data.channels.filter((row) => row.sessions !== row.previous);
  return sort(
    changed,
    (a, b) =>
      Math.abs(b.sessions - b.previous) - Math.abs(a.sessions - a.previous),
  )[0];
}

function landingPageWithoutSignups(data: TrafficOverview | undefined) {
  if (!data?.signups.signups) return;
  return data.pages.find(
    (page) =>
      page.sessions >= 20 &&
      data.signups.byPage.first.some(
        (a) => a.key === page.path && a.clicks >= 5 && a.signups === 0,
      ),
  );
}

function useBriefing(projectId: string, days: FlowRange) {
  const sources = useQuery(hubSourcesOptions(projectId));
  const connected = sources.data?.sources.some(
    (s) => s.id === "posthog_traffic" && s.connected && s.lastSuccessAt,
  );
  const traffic = useQuery({
    ...trafficOverviewOptions(projectId, days),
    enabled: !!connected,
    placeholderData: undefined,
  });
  const { report, loading } = useActivity(projectId);
  return {
    report,
    traffic,
    pending: sources.isPending || loading || (connected && traffic.isPending),
  };
}
export function Briefing({
  children,
  projectId,
  days = 28,
  overview = false,
  showSignups = true,
}: {
  projectId: string;
  days?: FlowRange;
  children?: React.ReactNode;
  overview?: boolean;
  showSignups?: boolean;
}) {
  const { report, traffic, pending } = useBriefing(projectId, days);
  if (pending)
    return (
      <Panel>
        <div
          className="o-growth-body"
          role="status"
          aria-label="Loading insights"
        >
          <span className="o-ghost h-4 w-40" />
          <span className="o-ghost h-16 w-full" />
        </div>
      </Panel>
    );
  const firstWeek = report?.retention.summary.find((cell) => cell.week === 1);
  const data = traffic.data;
  const signup = data?.signups;
  const mover = biggestChange(data);
  const unknown = signup ? signup.noClickId + signup.unmatched : 0;
  const activation = report?.funnel.steps.find(
    (s) => s.key === "first_manual_weight",
  );
  const missed = activation ? activation.eligible - activation.count : 0;
  const top = showSignups ? landingPageWithoutSignups(data) : undefined;
  const show =
    !!mover ||
    !!firstWeek?.eligible ||
    !!missed ||
    !!top ||
    (showSignups && unknown > 0);
  const changes = show ? (
    <Panel>
      <PanelHead
        title={overview ? "What stands out" : "Where to investigate"}
      />
      {firstWeek && firstWeek.eligible > 0 && report ? (
        <Link
          className="o-growth-finding"
          to="/p/$projectId/retention"
          params={{ projectId }}
        >
          <TargetIcon aria-hidden />
          <span>
            <strong>
              {fmtShare(firstWeek.retained, firstWeek.eligible)} returned in
              week one
            </strong>
            <small>
              {fmtInt(firstWeek.retained)} of {fmtInt(firstWeek.eligible)}{" "}
              eligible signups · {report.periodDays}-day report through{" "}
              {report.generatedAt.slice(0, 10)}
            </small>
          </span>
          <CaretRightIcon aria-hidden />
        </Link>
      ) : null}
      {missed > 0 && report ? (
        <Link
          className="o-growth-finding"
          to="/p/$projectId/engagement"
          params={{ projectId }}
        >
          <TargetIcon aria-hidden />
          <span>
            <strong>
              {fmtInt(missed)} finished setup without a manual log yet
            </strong>
            <small>
              Review the first logging experience · {report.periodDays}-day
              signup group
            </small>
          </span>
          <CaretRightIcon aria-hidden />
        </Link>
      ) : null}
      {mover ? (
        <Link
          className="o-growth-finding"
          to="/p/$projectId/traffic"
          params={{ projectId }}
          search={{ days, f: "channel:" + encodeURIComponent(mover.channel) }}
        >
          {mover.sessions > mover.previous ? (
            <ArrowUpRightIcon aria-hidden />
          ) : (
            <ArrowDownRightIcon aria-hidden />
          )}
          <span>
            <strong>
              {channelLabel(mover.channel)} brought{" "}
              {fmtInt(Math.abs(mover.sessions - mover.previous))}{" "}
              {mover.sessions > mover.previous ? "more" : "fewer"} visits
            </strong>
            <small>
              {fmtInt(mover.previous)} → {fmtInt(mover.sessions)} visits versus
              the prior {days} days. Check landing pages.
            </small>
          </span>
          <CaretRightIcon aria-hidden />
        </Link>
      ) : null}
      {showSignups && unknown > 0 && signup ? (
        <Link
          className="o-growth-finding"
          to="/p/$projectId/settings/integrations"
          params={{ projectId }}
          hash="attribution"
        >
          <TargetIcon aria-hidden />
          <span>
            <strong>
              {fmtInt(unknown)} of {fmtInt(signup.signups)} signups have no
              matching website click
            </strong>
            <small>
              Check attribution coverage. Store signups can also come directly.
            </small>
          </span>
          <CaretRightIcon aria-hidden />
        </Link>
      ) : null}
      {top ? (
        <Link
          className="o-growth-finding"
          to="/p/$projectId/discovery"
          params={{ projectId }}
          search={{ page: top.path, days }}
        >
          <TargetIcon aria-hidden />
          <span>
            <strong>{top.path} had clicks but no credited signups</strong>
            <small>
              Review the signup link and offer on this landing page.
            </small>
          </span>
          <CaretRightIcon aria-hidden />
        </Link>
      ) : null}
    </Panel>
  ) : null;
  const channels =
    overview && data?.channels.some((row) => row.sessions > 0) ? (
      <Channels
        projectId={projectId}
        days={days}
        data={data}
        showSignups={showSignups}
      />
    ) : null;
  return (
    <>
      {traffic.isError ? (
        <p role="alert">
          Channel detail unavailable.{" "}
          <button
            className="o-btn o-btn-quiet o-sm"
            onClick={() => void traffic.refetch()}
          >
            Retry
          </button>
        </p>
      ) : null}
      {changes && channels ? (
        <div className="o-viz-grid">
          {changes}
          {channels}
        </div>
      ) : (
        (changes ?? channels)
      )}
      {children}
    </>
  );
}
