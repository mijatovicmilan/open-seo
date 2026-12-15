import { Link } from "@tanstack/react-router";
import { sort } from "remeda";
import { UsersThreeIcon } from "@phosphor-icons/react";
import { cn } from "cn";
import { cssVars, fmtInt, SectionMessage } from "@/client/components/optic";
import {
  DashPanel,
  Ghost,
  PanelError,
  PanelLink,
} from "@/client/features/dashboard/parts";
import { LoadError } from "@/client/features/settings/optic/layout";
import {
  FLOW_CHANNEL_LABELS,
  FLOW_CHANNELS,
  type FlowChannel,
} from "@/types/schemas/hub-flow";
import { AI_CHANNEL } from "@/types/schemas/hub-traffic";
import { needHref } from "../hubQueries";
import { ChannelChart } from "../traffic/ChannelChart";
import {
  channelColor,
  OTHER_COLOR,
  percent,
  type TrafficOverview,
} from "../traffic/trafficQueries";
import type { Flow } from "../flow/flowQueries";
import { changeOf } from "../flow/flowView";
import { stepOf } from "./overviewModel";
import { Delta } from "./overviewParts";

// Seenly growth hub, dashboard overview (fork feature, see
// FORK-CHANGES.md): where visitors come from. Sessions per channel against
// the 28 days before, AI assistants first and by name, the daily mix, and
// the pages people land on. PostHog's channels as the flow groups them;
// the chart keeps PostHog's own names.

const icon = <UsersThreeIcon className="o-dash-src-ic" aria-hidden />;

/** Shown on the dashboard; the Traffic screen lists them all. */
const TOP_PAGES = 5;
const CHART_HEIGHT = 212;

/** The chart's colour for a flow channel (search engines share PostHog's
 *  "Organic Search"). */
const CHANNEL_CHART: Partial<Record<FlowChannel, string>> = {
  ai: AI_CHANNEL,
  google: "Organic Search",
  bing: "Organic Search",
  other_search: "Organic Search",
  direct: "Direct",
  referral_social: "Referral",
};

const isChannel = (key: string): key is FlowChannel =>
  FLOW_CHANNELS.some((channel) => channel === key);

const colorOf = (channel: FlowChannel) => {
  const name = CHANNEL_CHART[channel];
  return name ? channelColor(name) : OTHER_COLOR;
};

function Channels({
  flow,
  traffic,
}: {
  flow: Flow;
  traffic: TrafficOverview | undefined;
}) {
  const visited = stepOf(flow, "visited");
  const total = visited.value ?? 0;
  const partial = visited.partial;
  // AI assistants lead, even at zero; then the busiest.
  const rows = sort(
    visited.metrics.flatMap((metric) =>
      isChannel(metric.key) &&
      (metric.key === "ai" || (metric.value ?? 0) + (metric.previous ?? 0) > 0)
        ? [{ ...metric, channel: metric.key }]
        : [],
    ),
    (a, b) =>
      Number(b.channel === "ai") - Number(a.channel === "ai") ||
      (b.value ?? 0) - (a.value ?? 0),
  );
  const assistants = traffic?.aiSources ?? [];
  return (
    <div className="min-w-0">
      <div className="o-dash-list-head o-hub-channels-head">
        <span>Channel</span>
        <span>Sessions</span>
        <span>Share</span>
        <span>Change</span>
      </div>
      <ul className="o-dash-list o-hub-channels">
        {rows.map((metric) => {
          const { channel } = metric;
          return (
            <li key={channel}>
              <span
                className={cn("o-hub-channel", channel === "ai" && "o-hub-ai")}
              >
                <i
                  className="o-dot"
                  style={cssVars({ "--c": colorOf(channel) })}
                  aria-hidden
                />
                <span>{FLOW_CHANNEL_LABELS[channel]}</span>
              </span>
              <span className="o-dash-n o-tnum">{fmtInt(metric.value)}</span>
              <span className="o-dash-n o-tnum">
                {percent(metric.value ?? 0, total)}
              </span>
              <span className="o-dash-n">
                <Delta
                  change={changeOf(metric.value, metric.previous, { partial })}
                />
              </span>
            </li>
          );
        })}
      </ul>
      <p className="o-hub-line o-hub-gap" title={assistantsText(assistants)}>
        {traffic ? assistantsText(assistants) : " "}
      </p>
    </div>
  );
}

function assistantsText(rows: TrafficOverview["aiSources"]) {
  return rows.length > 0
    ? `AI assistants: ${rows.map((row) => `${row.label} ${fmtInt(row.sessions)}`).join(" · ")}`
    : "No visits from AI assistants in the last 28 days.";
}

function TopPages({
  projectId,
  traffic,
}: {
  projectId: string;
  traffic: TrafficOverview;
}) {
  const total = traffic.channels.reduce((sum, row) => sum + row.sessions, 0);
  const pages = traffic.pages.slice(0, TOP_PAGES);
  if (pages.length === 0) {
    return (
      <p className="o-hub-line o-hub-gap">
        No landing pages in the last 28 days.
      </p>
    );
  }
  return (
    <>
      <div className="o-dash-list-head o-hub-pages-head">
        <span>Page</span>
        <span>Sessions</span>
        <span>Share</span>
        <span className="o-hub-ai-col">From AI</span>
      </div>
      <ul className="o-dash-list o-hub-pages">
        {pages.map((page) => (
          <li key={page.path}>
            <Link
              to="/p/$projectId/discovery"
              params={{ projectId }}
              search={{ page: page.path }}
              className="o-hub-path"
              title={page.path}
            >
              {page.path}
            </Link>
            <span className="o-dash-n o-tnum">{fmtInt(page.sessions)}</span>
            <span className="o-dash-n o-tnum">
              {percent(page.sessions, total)}
            </span>
            <span className="o-dash-n o-tnum o-hub-ai-col">
              {fmtInt(page.channels[AI_CHANNEL] ?? 0)}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** A list's head and rows while it loads. */
function GhostRows({ rows }: { rows: number }) {
  return (
    <div aria-hidden>
      <div className="o-dash-list-head" />
      <ul className="o-dash-list">
        {Array.from({ length: rows }, (_, index) => (
          <li key={index} className="grid-cols-[minmax(0,1fr)_64px]!">
            <Ghost width={`${60 - index * 6}%`} />
            <Ghost width={40} />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function VisitorsPanel({
  projectId,
  flow,
  traffic,
}: {
  projectId: string;
  flow: {
    data: Flow | null;
    error: unknown;
    retry: () => void;
    retrying: boolean;
  };
  traffic: {
    data: TrafficOverview | undefined;
    error: unknown;
    retry: () => void;
    retrying: boolean;
  };
}) {
  const visited = flow.data ? stepOf(flow.data, "visited") : null;
  return (
    <DashPanel
      id="hub-visitors"
      title="Where visitors come from"
      icon={icon}
      meta="Last 28 days"
      action={
        projectId ? (
          <PanelLink to="/p/$projectId/traffic" params={{ projectId }}>
            Traffic
          </PanelLink>
        ) : undefined
      }
      className="o-hub-cq"
      wide
    >
      {flow.error && !flow.data ? (
        <PanelError
          title="Couldn't load the visits"
          error={flow.error}
          onRetry={flow.retry}
          retrying={flow.retrying}
        />
      ) : visited?.empty ? (
        <SectionMessage
          icon={UsersThreeIcon}
          title="No visits to show yet"
          compact
          actions={
            visited.empty.href ? (
              <Link
                to={needHref(projectId, visited.empty.href)}
                className="o-btn o-btn-secondary o-sm"
              >
                {visited.empty.fix}
              </Link>
            ) : null
          }
        >
          {visited.empty.reason} Once PostHog's visits are read, this shows each
          channel (AI assistants by name), the daily mix and the pages people
          land on.
        </SectionMessage>
      ) : (
        <div className="o-dash-body" aria-busy={flow.data ? undefined : true}>
          <div className="o-hub-visits">
            {flow.data ? (
              <Channels flow={flow.data} traffic={traffic.data} />
            ) : (
              <GhostRows rows={4} />
            )}
            <div className="min-w-0">
              {traffic.error && !traffic.data ? (
                <LoadError
                  error={traffic.error}
                  fallback="The daily visits could not be loaded."
                  onRetry={traffic.retry}
                  retrying={traffic.retrying}
                />
              ) : traffic.data ? (
                <ChannelChart overview={traffic.data} />
              ) : (
                <div className="o-ghost" style={{ height: CHART_HEIGHT }} />
              )}
            </div>
          </div>
          <h3 className="o-hub-sub">Top landing pages</h3>
          {traffic.data ? (
            <TopPages projectId={projectId} traffic={traffic.data} />
          ) : traffic.error ? null : (
            <GhostRows rows={TOP_PAGES} />
          )}
        </div>
      )}
    </DashPanel>
  );
}
