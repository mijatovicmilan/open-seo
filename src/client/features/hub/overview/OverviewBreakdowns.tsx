import { useNavigate } from "@tanstack/react-router";
import { sort } from "remeda";
import {
  DesktopIcon,
  DeviceMobileIcon,
  DeviceTabletIcon,
  QuestionIcon,
  RobotIcon,
} from "@phosphor-icons/react";
import { cssVars } from "@/client/components/optic";
import { PanelLink } from "@/client/features/dashboard/parts";
import {
  FLOW_CHANNEL_LABELS,
  FLOW_CHANNELS,
  type FlowChannel,
} from "@/types/schemas/hub-flow";
import { AI_CHANNEL } from "@/types/schemas/hub-traffic";
import type { HubBreakdowns } from "../breakdownsQueries";
import type { Flow } from "../flow/flowQueries";
import type { TrafficOverview } from "../traffic/trafficQueries";
import { BreakdownCard } from "../viz/BreakdownCard";
import { CountryList } from "../viz/CountryList";
import { Delta } from "../viz/Delta";
import { RankList, type RankRow } from "../viz/RankList";
import { WorldMap } from "../viz/WorldMap";
import { OVERVIEW_DAYS, stepOf } from "./overviewModel";

// Seenly growth hub, dashboard overview (fork feature, see
// FORK-CHANGES.md): where visits come from, what they land on, from which
// countries and on which devices, as two by two cards of rank lists.
// Countries and devices are PostHog's visits when the sync has stored
// them, Search Console's clicks (or impressions while there are no clicks)
// otherwise, and as a second tab.

/** One colour per channel, the same wherever channels are drawn here. */
const CHANNEL_COLOR: Record<FlowChannel, string> = {
  ai: "var(--o-chart-7)",
  google: "var(--o-chart-3)",
  bing: "var(--o-chart-1)",
  other_search: "var(--o-chart-4)",
  direct: "var(--o-chart-2)",
  referral_social: "var(--o-chart-5)",
  other: "var(--o-chart-other)",
  unknown: "var(--o-chart-other)",
};

const isChannel = (key: string): key is FlowChannel =>
  FLOW_CHANNELS.some((channel) => channel === key);

const dot = (color: string) => (
  <i className="o-dot" style={cssVars({ "--c": color })} aria-hidden />
);

const range = `in the last ${OVERVIEW_DAYS} days`;

function channelRows(flow: Flow): RankRow[] {
  const visited = stepOf(flow, "visited");
  return visited.metrics.flatMap((metric) =>
    isChannel(metric.key) &&
    (metric.key === "ai" || (metric.value ?? 0) + (metric.previous ?? 0) > 0)
      ? [
          {
            key: metric.key,
            label: FLOW_CHANNEL_LABELS[metric.key],
            icon: dot(CHANNEL_COLOR[metric.key]),
            value: metric.value ?? 0,
            sub: (
              <Delta
                delta={{
                  current: metric.value,
                  previous: metric.previous,
                  better: "up",
                  partial: visited.partial,
                }}
              />
            ),
          },
        ]
      : [],
  );
}

const DEVICE_ICON: Record<string, typeof DesktopIcon> = {
  desktop: DesktopIcon,
  mobile: DeviceMobileIcon,
  tablet: DeviceTabletIcon,
};

function deviceRow(key: string, value: number): RankRow {
  const Icon = DEVICE_ICON[key.toLowerCase()] ?? QuestionIcon;
  const name = key ? key[0]?.toUpperCase() + key.slice(1).toLowerCase() : "";
  return {
    key: key || "unknown",
    label: name || "Unknown",
    icon: <Icon aria-hidden />,
    value,
  };
}

/** Search rows count clicks, or impressions while nothing was clicked. */
function searchMeasure(rows: SearchRow[]) {
  const clicks = rows.some((row) => row.current.clicks > 0);
  return {
    head: clicks ? "Clicks" : "Impressions",
    value: (row: (typeof rows)[number]) =>
      clicks ? row.current.clicks : row.current.impressions,
  };
}

type SearchRow = HubBreakdowns["search"]["country"][number];

/** Search countries with a number to show. */
function searchCountries(
  search: HubBreakdowns["search"] | undefined,
  value: (row: SearchRow) => number,
) {
  return (search?.country ?? [])
    .map((row) => ({ code: row.key, value: value(row) }))
    .filter((row) => row.value > 0);
}

export function OverviewBreakdowns({
  projectId,
  flow,
  traffic,
  breakdowns,
}: {
  projectId: string;
  flow: Flow | null;
  traffic: TrafficOverview | undefined;
  breakdowns: HubBreakdowns | undefined;
}) {
  const navigate = useNavigate();
  const openPage = (path: string) =>
    void navigate({
      to: "/p/$projectId/discovery",
      params: { projectId },
      search: { page: path },
    });

  const pages = traffic?.pages ?? [];
  const fromAi = sort(
    pages.filter((page) => (page.channels[AI_CHANNEL] ?? 0) > 0),
    (a, b) => (b.channels[AI_CHANNEL] ?? 0) - (a.channels[AI_CHANNEL] ?? 0),
  );

  const visits = breakdowns?.visits;
  const search = breakdowns?.search;
  const hasVisitCountries = (visits?.country.length ?? 0) > 0;
  const hasVisitDevices = (visits?.device.length ?? 0) > 0;
  const country = searchMeasure(search?.country ?? []);
  const device = searchMeasure(search?.device ?? []);
  const countryRows = hasVisitCountries
    ? (visits?.country ?? []).map((row) => ({
        code: row.key,
        value: row.current.sessions,
        sub: (
          <Delta
            delta={{
              current: row.current.sessions,
              previous: row.previous.sessions,
              better: "up",
            }}
          />
        ),
      }))
    : searchCountries(search, country.value);
  const searchCountryRows = searchCountries(search, country.value);
  const countryHead = hasVisitCountries ? "Visits" : country.head;
  const noSearch = search?.periods
    ? `No search data ${range}.`
    : "Search Console has not synced yet.";

  const countryTabs = [
    {
      id: "list",
      label: hasVisitCountries ? "Visits" : "Search",
      content: (
        <CountryList
          rows={countryRows}
          valueHead={countryHead}
          loading={!breakdowns}
          empty={hasVisitCountries ? `No visits ${range}.` : noSearch}
        />
      ),
    },
    ...(hasVisitCountries
      ? [
          {
            id: "search",
            label: "Search",
            content: (
              <CountryList
                rows={searchCountryRows}
                valueHead={country.head}
                empty={noSearch}
              />
            ),
          },
        ]
      : []),
    {
      id: "map",
      label: "Map",
      content: (
        <WorldMap
          rows={countryRows.filter((row) => row.code)}
          valueLabel={countryHead}
        />
      ),
    },
  ];

  const searchDevices = (search?.device ?? [])
    .map((row) => deviceRow(row.key, device.value(row)))
    .filter((row) => row.value > 0);
  const deviceTabs = [
    ...(hasVisitDevices
      ? [
          {
            id: "visits",
            label: "Visits",
            content: (
              <RankList
                rows={(visits?.device ?? []).map((row) =>
                  deviceRow(row.key, row.current.sessions),
                )}
                labelHead="Device"
                valueHead="Visits"
              />
            ),
          },
        ]
      : []),
    {
      id: "search",
      label: "Search",
      content: (
        <RankList
          rows={searchDevices}
          labelHead="Device"
          valueHead={device.head}
          loading={!breakdowns}
          empty={noSearch}
        />
      ),
    },
  ];

  return (
    <div className="o-viz-grid">
      <BreakdownCard
        title="Channels"
        actions={
          projectId ? (
            <PanelLink to="/p/$projectId/traffic" params={{ projectId }}>
              Traffic
            </PanelLink>
          ) : null
        }
        tabs={[
          {
            id: "channels",
            label: "Channels",
            content: (
              <RankList
                rows={flow ? channelRows(flow) : []}
                labelHead="Channel"
                valueHead="Visits"
                loading={!flow}
                empty={`No visits ${range}.`}
              />
            ),
          },
          {
            id: "ai",
            label: "AI",
            content: (
              <RankList
                rows={(traffic?.aiSources ?? []).map((row) => ({
                  key: row.source || "other",
                  label: row.label,
                  icon: <RobotIcon aria-hidden />,
                  value: row.sessions,
                }))}
                labelHead="Assistant"
                valueHead="Visits"
                loading={!traffic}
                empty={`No visits from AI assistants ${range}.`}
              />
            ),
          },
        ]}
      />
      <BreakdownCard
        title="Top pages"
        tabs={[
          {
            id: "landing",
            label: "Landing",
            content: (
              <RankList
                rows={pages.map((page) => ({
                  key: page.path,
                  label: page.path,
                  value: page.sessions,
                }))}
                labelHead="Page"
                valueHead="Visits"
                title="All landing pages"
                loading={!traffic}
                onSelect={openPage}
                empty={`No landing pages ${range}.`}
              />
            ),
          },
          {
            id: "ai",
            label: "From AI",
            content: (
              <RankList
                rows={fromAi.map((page) => ({
                  key: page.path,
                  label: page.path,
                  value: page.channels[AI_CHANNEL] ?? 0,
                }))}
                labelHead="Page"
                valueHead="AI visits"
                title="Pages AI assistants sent visits to"
                loading={!traffic}
                onSelect={openPage}
                empty={`No visits from AI assistants ${range}.`}
              />
            ),
          },
        ]}
      />
      <BreakdownCard title="Countries" tabs={countryTabs} />
      <BreakdownCard title="Devices" tabs={deviceTabs} />
    </div>
  );
}
