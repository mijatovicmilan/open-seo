import type { ReactNode } from "react";
import {
  DesktopIcon,
  DeviceMobileIcon,
  DeviceTabletIcon,
  QuestionIcon,
} from "@phosphor-icons/react";
import { cssVars, Favicon, Panel, PanelHead } from "@/client/components/optic";
import { TRAFFIC_OPERATORS } from "@/shared/trafficOperators";
import { AI_CHANNEL } from "@/types/schemas/hub-traffic";
import type { HubBreakdowns } from "../breakdownsQueries";
import { BreakdownCard, type BreakdownTab } from "../viz/BreakdownCard";
import { CountryList } from "../viz/CountryList";
import { Delta } from "../viz/Delta";
import { fmtPercent } from "../viz/format";
import { RankList, type RankRow } from "../viz/RankList";
import { WorldMap } from "../viz/WorldMap";
import { channelColor, channelLabel } from "../viz/channels";
import { previousIsPartial } from "./trafficModel";
import type { TrafficOverview } from "./trafficQueries";
import type { TrafficFilters } from "./TrafficBoard";

// Seenly growth hub, Traffic (fork feature, see FORK-CHANGES.md): the
// Traffic screen's breakdown cards, as Plausible lays them out: where
// visits come from, where they land, countries, and devices. A click on a
// channel or a country filters the screen. Every card follows the channel
// filter; a card or tab that is not split by country says so in its
// corner under a country filter.

type Field = "channel" | "country";
type Select = (field: Field, value: string) => void;

/** The favicon host of a source operator: its assistant's or search
 *  engine's own domain. */
function operatorHost(id: string): string | null {
  const operator = TRAFFIC_OPERATORS.find((entry) => entry.id === id);
  const host = operator?.aiReferrers[0] ?? operator?.searchReferrers[0];
  return host ? host.replace(/\.\*$/, ".com") : null;
}

const dot = (color: string) => (
  <span className="o-hub-traffic-dot" style={cssVars({ "--c": color })} />
);

const DEVICE_ICONS: Record<string, ReactNode> = {
  desktop: <DesktopIcon aria-hidden />,
  mobile: <DeviceMobileIcon aria-hidden />,
  tablet: <DeviceTabletIcon aria-hidden />,
};

/** The corner note of a card the filter does not narrow. */
export function Scope({ note }: { note: string | null }) {
  return note ? (
    <span
      className="o-hub-traffic-scope"
      title="This card is not split by the filter."
    >
      {note}
    </span>
  ) : null;
}

/** "All countries" while a country filter is on: every card follows the
 *  channel filter, but only Countries and Channels split by country. */
export function scopeNote(filters: TrafficFilters): string | null {
  return filters.country ? "All countries" : null;
}

/** Channels, AI assistants, referrers and utm_source. */
export function SourcesCard({
  overview,
  filters,
  onSelect,
}: {
  overview: TrafficOverview | undefined;
  filters: TrafficFilters;
  onSelect: Select;
}) {
  const loading = !overview;
  const partial = overview ? previousIsPartial(overview) : false;
  // Under a country filter, that country's channels.
  const channelRows =
    (filters.country ? overview?.country?.channels : overview?.channels) ?? [];
  const channels: RankRow[] = channelRows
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
            partial,
          }}
        />
      ),
    }));
  // AI assistants are a channel of their own: none under another's filter.
  const otherChannel = !!filters.channel && filters.channel !== AI_CHANNEL;
  const ai: RankRow[] = (otherChannel ? [] : (overview?.aiSources ?? [])).map(
    (row) => {
      const host = row.source ? operatorHost(row.source) : null;
      return {
        key: row.source || "other",
        label: row.label,
        icon: host ? <Favicon domain={host} /> : <QuestionIcon aria-hidden />,
        value: row.sessions,
      };
    },
  );
  const allCountries = <Scope note={scopeNote(filters)} />;
  const referrers: RankRow[] = (overview?.referrers ?? []).map((row) => ({
    key: row.key,
    label: row.key || "Direct / none",
    icon: row.key ? <Favicon domain={row.key} /> : dot(channelColor("Direct")),
    value: row.sessions,
  }));
  const utm: RankRow[] = (overview?.utmSources ?? [])
    .filter((row) => row.key)
    .map((row) => ({ key: row.key, label: row.key, value: row.sessions }));

  const tabs: BreakdownTab[] = [
    {
      id: "channels",
      label: "Channels",
      content: (
        <RankList
          rows={channels}
          labelHead="Channel"
          valueHead="Visits"
          title="All channels"
          loading={loading}
          onSelect={(key) => onSelect("channel", key)}
          selectedKey={filters.channel}
        />
      ),
    },
    {
      id: "ai",
      label: "AI",
      content: (
        <RankList
          rows={ai}
          labelHead="AI assistant"
          valueHead="Visits"
          title="All AI assistants"
          loading={loading}
          empty={
            otherChannel
              ? "No AI assistant visits under this channel filter."
              : "No visits from AI assistants in this period."
          }
        />
      ),
      note: allCountries,
    },
    {
      id: "referrers",
      label: "Referrers",
      content: (
        <RankList
          rows={referrers}
          labelHead="Referrer"
          valueHead="Visits"
          title="All referrers"
          loading={loading}
          empty="No referrers stored yet. They fill in with the next PostHog sync."
        />
      ),
      note: allCountries,
    },
    ...(utm.length > 0
      ? [
          {
            id: "utm",
            label: "UTM",
            content: (
              <RankList
                rows={utm}
                labelHead="utm_source"
                valueHead="Visits"
                title="All utm_source values"
              />
            ),
            note: allCountries,
          },
        ]
      : []),
  ];
  // The channel filter is the Channels tab's own selected row.
  return <BreakdownCard title="Sources" tabs={tabs} />;
}

/** Landing pages: all of them, or the ones AI assistants send people to. */
export function PagesCard({
  overview,
  filters,
}: {
  overview: TrafficOverview | undefined;
  filters: TrafficFilters;
}) {
  const loading = !overview;
  const rows = (channel: string | null): RankRow[] =>
    (overview?.pages ?? [])
      .map((page) => ({
        key: page.path,
        label: page.path,
        value: channel ? (page.channels[channel] ?? 0) : page.sessions,
      }))
      .filter((row) => row.value > 0);
  const otherChannel = !!filters.channel && filters.channel !== AI_CHANNEL;
  const more =
    overview && overview.pageCount > overview.pages.length
      ? ` (top ${overview.pages.length} of ${overview.pageCount})`
      : "";
  return (
    <BreakdownCard
      title="Pages"
      actions={<Scope note={scopeNote(filters)} />}
      tabs={[
        {
          id: "entry",
          label: "Entry",
          content: (
            <RankList
              rows={rows(filters.channel)}
              labelHead="Entry page"
              valueHead="Visits"
              title={`All entry pages${more}`}
              loading={loading}
            />
          ),
        },
        {
          id: "ai",
          label: "From AI",
          content: (
            <RankList
              rows={otherChannel ? [] : rows(AI_CHANNEL)}
              labelHead="Entry page"
              valueHead="AI visits"
              title="Entry pages from AI assistants"
              loading={loading}
              empty={
                otherChannel
                  ? "No AI assistant visits under this channel filter."
                  : "No visits from AI assistants in this period."
              }
            />
          ),
        },
      ]}
    />
  );
}

type Visits = HubBreakdowns["visits"];

/** Countries as a flag list, and a map of each country's share. */
export function CountriesCard({
  visits,
  filters,
  onSelect,
}: {
  visits: Visits | undefined;
  filters: TrafficFilters;
  onSelect: Select;
}) {
  const rows = visits?.country ?? [];
  const total = rows.reduce((sum, row) => sum + row.current.sessions, 0);
  const listed = rows
    .filter((row) => row.current.sessions > 0)
    .map((row) => ({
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
    }));
  const select = (code: string) => {
    if (code) onSelect("country", code);
  };
  const mapped = listed.filter((row) => row.code);
  return (
    <Panel className="o-viz-card">
      <PanelHead title="Countries" />
      <div className="o-traffic-countries">
        <CountryList
          rows={listed}
          valueHead="Visits"
          loading={!visits}
          onSelect={select}
          selectedKey={filters.country}
          empty="No countries stored yet. They fill in with the next PostHog sync."
        />
        {!visits || mapped.length > 0 ? (
          <WorldMap
            rows={mapped.map((row) => ({
              code: row.code,
              value: row.value / total,
            }))}
            format={fmtPercent}
            valueLabel="Share of visits"
            onSelect={select}
            selectedKey={filters.country}
          />
        ) : null}
      </div>
    </Panel>
  );
}

function dimRows(
  rows: Visits["device"],
  icon?: (key: string) => ReactNode,
): RankRow[] {
  return rows
    .filter((row) => row.current.sessions > 0)
    .map((row) => ({
      key: row.key,
      label: row.key || "Unknown",
      icon: icon?.(row.key),
      value: row.current.sessions,
    }));
}

/** Devices, browsers and operating systems. */
export function DevicesCard({
  visits,
  filters,
}: {
  visits: Visits | undefined;
  filters: TrafficFilters;
}) {
  const list = (rows: RankRow[], head: string, title: string) => (
    <RankList
      rows={rows}
      labelHead={head}
      valueHead="Visits"
      title={title}
      loading={!visits}
      empty="Nothing stored yet. It fills in with the next PostHog sync."
    />
  );
  return (
    <BreakdownCard
      title="Devices"
      actions={<Scope note={scopeNote(filters)} />}
      tabs={[
        {
          id: "device",
          label: "Device",
          content: list(
            dimRows(
              visits?.device ?? [],
              (key) =>
                DEVICE_ICONS[key.toLowerCase()] ?? <QuestionIcon aria-hidden />,
            ),
            "Device",
            "All devices",
          ),
        },
        {
          id: "browser",
          label: "Browser",
          content: list(
            dimRows(visits?.browser ?? []),
            "Browser",
            "All browsers",
          ),
        },
        {
          id: "os",
          label: "OS",
          content: list(
            dimRows(visits?.os ?? []),
            "Operating system",
            "All operating systems",
          ),
        },
      ]}
    />
  );
}
