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
import { AI_CHANNEL } from "@/types/schemas/hub-traffic";
import type { HubBreakdowns } from "../breakdownsQueries";
import { previousIsPartial } from "../traffic/trafficModel";
import type { TrafficOverview } from "../traffic/trafficQueries";
import { BreakdownCard } from "../viz/BreakdownCard";
import { channelColor, channelLabel } from "../viz/channels";
import { CountryList } from "../viz/CountryList";
import { Delta } from "../viz/Delta";
import { RankList, type RankRow } from "../viz/RankList";
import { WorldMap } from "../viz/WorldMap";
import { OVERVIEW_DAYS } from "./overviewModel";

// Seenly growth hub, dashboard overview (fork feature, see
// FORK-CHANGES.md): where visits come from, what they land on, from which
// countries and on which devices, as two by two cards of rank lists.
// Channels are the Traffic screen's, named and coloured as there.
// Countries and devices are PostHog's visits when the sync has stored
// them, Search Console's clicks (or impressions while there are no clicks)
// otherwise, and as a second tab. A row without visits in the range is
// left out, whatever it had before.

const dot = (color: string) => (
  <i className="o-dot" style={cssVars({ "--c": color })} aria-hidden />
);

const range = `in the last ${OVERVIEW_DAYS} days`;

function channelRows(traffic: TrafficOverview): RankRow[] {
  return traffic.channels
    .filter((row) => row.sessions > 0)
    .map((row) => ({
      key: row.channel,
      label: channelLabel(row.channel),
      icon: dot(channelColor(row.channel)),
      value: row.sessions,
      sub: (
        <Delta
          delta={{
            current: row.sessions,
            previous: row.previous,
            better: "up",
            partial: previousIsPartial(traffic),
          }}
        />
      ),
    }));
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

type VisitRow = HubBreakdowns["visits"]["country"][number];

/** PostHog rows with visits in the range. */
const visitRows = (rows: VisitRow[] | undefined) =>
  (rows ?? []).filter((row) => row.current.sessions > 0);

export function OverviewBreakdowns({
  hideEmpty = false,
  projectId,
  traffic,
  breakdowns,
}: {
  projectId: string;
  hideEmpty?: boolean;
  traffic: TrafficOverview | null | undefined;
  breakdowns: HubBreakdowns | null | undefined;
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
  const hasVisitCountries = visitRows(visits?.country).length > 0;
  const hasVisitDevices = visitRows(visits?.device).length > 0;
  const hasRows = [
    pages.length,
    traffic?.channels.length,
    hasVisitCountries,
    hasVisitDevices,
    search?.country.length,
    search?.device.length,
  ].some(Boolean);
  if (hideEmpty && !hasRows) return null;
  const country = searchMeasure(search?.country ?? []);
  const device = searchMeasure(search?.device ?? []);
  const countryRows = hasVisitCountries
    ? visitRows(visits?.country).map((row) => ({
        code: row.key,
        value: row.current.sessions,
        sub: (
          <Delta
            delta={{
              current: row.current.sessions,
              previous: row.previous.sessions,
              better: "up",
              partial: visits?.previousPartial,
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
          loading={breakdowns === undefined}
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
  // The first tab keeps its id while the data lands, so the card opens
  // on Visits like Countries rather than staying on the loading tab.
  const deviceTabs = [
    {
      id: "list",
      label: hasVisitDevices ? "Visits" : "Search",
      content: hasVisitDevices ? (
        <RankList
          rows={visitRows(visits?.device).map((row) => ({
            ...deviceRow(row.key, row.current.sessions),
            sub: (
              <Delta
                delta={{
                  current: row.current.sessions,
                  previous: row.previous.sessions,
                  better: "up",
                  partial: visits?.previousPartial,
                }}
              />
            ),
          }))}
          labelHead="Device"
          valueHead="Visits"
        />
      ) : (
        <RankList
          rows={searchDevices}
          labelHead="Device"
          valueHead={device.head}
          loading={breakdowns === undefined}
          empty={noSearch}
        />
      ),
    },
    ...(hasVisitDevices
      ? [
          {
            id: "search",
            label: "Search",
            content: (
              <RankList
                rows={searchDevices}
                labelHead="Device"
                valueHead={device.head}
                empty={noSearch}
              />
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="o-viz-grid">
      {traffic !== null && (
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
                  rows={traffic ? channelRows(traffic) : []}
                  labelHead="Channel"
                  valueHead="Visits"
                  title="All channels"
                  loading={traffic === undefined}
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
                  loading={traffic === undefined}
                  empty={`No visits from AI assistants ${range}.`}
                />
              ),
            },
          ]}
        />
      )}
      {/* The short lists share a row, then the long ones, so no card sits
          mostly empty beside a taller one. */}
      {breakdowns !== null && (
        <BreakdownCard title="Devices" tabs={deviceTabs} />
      )}
      {traffic !== null && (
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
                  loading={traffic === undefined}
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
                  loading={traffic === undefined}
                  onSelect={openPage}
                  empty={`No visits from AI assistants ${range}.`}
                />
              ),
            },
          ]}
        />
      )}
      {breakdowns !== null && (
        <BreakdownCard title="Countries" tabs={countryTabs} />
      )}
    </div>
  );
}
