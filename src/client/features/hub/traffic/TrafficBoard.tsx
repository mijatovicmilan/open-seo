import { useState } from "react";
import { Seg } from "@/client/components/optic";
import {
  AI_CHANNEL,
  UNKNOWN_CHANNEL,
  type TrafficRange,
} from "@/types/schemas/hub-traffic";
import type { FlowChannel } from "@/types/schemas/hub-flow";
import { needHref, type HubSource } from "../hubQueries";
import { marksOf } from "../ServiceIcon";
import type { FlowStep } from "../flow/flowQueries";
import { countryLabel } from "../viz/CountryList";
import { fmtPercent } from "../viz/format";
import { KpiBoard, type KpiTile } from "../viz/KpiBoard";
import type { TrendChartProps } from "../viz/TrendChart";
import {
  channelDays,
  channelPoints,
  channelSeries,
  previousIsPartial,
  sessionTotals,
  singlePoints,
} from "./trafficModel";
import { channelColor, channelLabel } from "../viz/channels";
import type { FlowPeople, TrafficOverview } from "./trafficQueries";

// Seenly growth hub, Traffic (fork feature, see FORK-CHANGES.md): the top
// of the Traffic screen. Visits, visitors, AI visits, clicks and signups
// as KPI tiles over one chart: the channel mix (counts or shares of 100%)
// for Visits, the selected number against the previous period otherwise.
// A channel or country filter narrows what can be narrowed; the rest says
// it is not split that way. The AI visits tile is the AI channel filter:
// picking it filters the screen to AI assistants, and that filter picks it.

export type TrafficFilters = { channel: string | null; country: string | null };

type Mode = "count" | "share";

const VISITS_INFO =
  "Sessions that started on the site, from PostHog: one visit, ending after 30 minutes without activity. Test accounts are left out.";
const VISITORS_INFO =
  "People per day, summed over the days: someone who comes back on another day counts again.";
const AI_INFO =
  "Visits whose referrer or utm_source is an AI assistant (ChatGPT, Claude, Perplexity, Gemini …), whatever PostHog's channel says.";
const CLICKS_INFO =
  "Site events with a click_id, first per click_id, as Flow and the dashboard count them.";
const KEY_EVENTS_INFO =
  "PostHog key events stand in for clicks until a site event carries a click_id, as on Flow and the dashboard.";
const SIGNUPS_INFO =
  "account_created events, first per click_id. Each is credited to the CTA click with the same click_id when the click came at most 7 days before; the rest are Unknown.";

const loading = (id: string, label: string): KpiTile => ({
  id,
  label,
  value: null,
  state: "loading",
});

const sum = (values: Array<number | null>) =>
  values.reduce<number>((total, value) => total + (value ?? 0), 0);

/** The Flow channel that is exactly one hub channel; the others (search
 *  split by engine, referral and social together) are not. */
const FLOW_CHANNEL_OF: Record<string, FlowChannel> = {
  [AI_CHANNEL]: "ai",
  Direct: "direct",
  [UNKNOWN_CHANNEL]: "unknown",
};

/** Why the flow's tiles have no number under the screen's filters, or
 *  null. */
function flowNotSplit(filters: TrafficFilters): string | null {
  if (filters.country) return "Not split by country";
  if (filters.channel && !FLOW_CHANNEL_OF[filters.channel]) {
    return "Not split by this channel";
  }
  return null;
}

/** Clicks or signups as the flow counts them, as a tile: of one channel
 *  under a channel filter. */
function flowTile(
  base: Pick<KpiTile, "id" | "label" | "info">,
  step: FlowStep | undefined,
  people: FlowPeople | null | undefined,
  projectId: string,
  filters: TrafficFilters,
): KpiTile {
  if (people === undefined) return { ...base, value: null, state: "loading" };
  const filtered = flowNotSplit(filters);
  if (filtered)
    return { ...base, value: null, state: "noData", reason: filtered };
  if (!step) {
    return {
      ...base,
      value: null,
      state: "noData",
      reason: "Could not be read",
    };
  }
  if (step.empty) {
    return {
      ...base,
      value: null,
      info: (
        <>
          {base.info} {step.empty.reason}
        </>
      ),
      ...(step.empty.href
        ? {
            state: "notConnected",
            cta: {
              label: step.empty.fix,
              href: needHref(projectId, step.empty.href),
            },
          }
        : { state: "noData", reason: "None yet" }),
    };
  }
  const flowChannel = filters.channel ? FLOW_CHANNEL_OF[filters.channel] : null;
  const metric = flowChannel
    ? step.metrics.find((entry) => entry.key === flowChannel)
    : null;
  const value = metric ? metric.value : step.value;
  const previous = metric ? metric.previous : step.previous;
  return {
    ...base,
    value,
    delta: {
      current: value,
      previous,
      better: "up",
      partial: step.partial,
    },
  };
}

function visitsTrend(
  overview: TrafficOverview,
  filters: TrafficFilters,
  mode: Mode,
  previousLabel: string,
): Omit<TrendChartProps, "height"> {
  if (filters.country && overview.country) {
    return {
      series: [
        {
          key: "visits",
          label: `Visits from ${countryLabel(filters.country)}`,
          color: "var(--o-chart-1)",
        },
      ],
      points: singlePoints(
        "visits",
        overview.country.daily.map((d) => ({
          date: d.date,
          value: d.sessions,
        })),
        overview.country.previousDaily.map((d) => d.sessions),
      ),
      previousLabel,
    };
  }
  if (filters.channel) {
    const days = channelDays(overview, filters.channel);
    return {
      series: [
        {
          key: "visits",
          label: channelLabel(filters.channel),
          color: channelColor(filters.channel),
        },
      ],
      points: singlePoints("visits", days.current, days.previous),
      previousLabel,
    };
  }
  const series = channelSeries(overview);
  return {
    series,
    points: channelPoints(overview, series, mode === "share"),
    stacked: true,
    percent: mode === "share",
    previousLabel,
  };
}

export function TrafficBoard({
  projectId,
  sources,
  overview,
  people,
  days,
  filters,
  onChannel,
}: {
  projectId: string;
  /** The connected sources, for the tiles' marks. */
  sources: HubSource[];
  overview: TrafficOverview | undefined;
  people: FlowPeople | null | undefined;
  days: TrafficRange;
  filters: TrafficFilters;
  /** Sets or removes the screen's channel filter. */
  onChannel: (channel: string | null) => void;
}) {
  const [picked, setPicked] = useState("visits");
  const [mode, setMode] = useState<Mode>("count");
  const previousLabel = `Previous ${days} days`;
  // AI visits is picked exactly while the screen is filtered to AI
  // assistants; under that filter Visits is the same number, so it reads
  // as AI visits.
  const ai = filters.channel === AI_CHANNEL;
  const selected = ai
    ? picked === "visits"
      ? "ai"
      : picked
    : picked === "ai"
      ? "visits"
      : picked;
  const select = (id: string) => {
    if (id === "ai") onChannel(AI_CHANNEL);
    else if (id === "visits" && ai) onChannel(null);
    setPicked(id);
  };
  const filtered = flowNotSplit(filters);
  const tiles: KpiTile[] = overview
    ? buildTiles(overview, filters, mode, previousLabel)
    : [
        loading("visits", "Visits"),
        loading("visitors", "Visitors"),
        loading("ai", "AI visits"),
      ];
  tiles.push(
    flowTile(
      {
        id: "clicks",
        label: people?.clicked.fallback ? "Key events" : "Clicks",
        info: people?.clicked.fallback ? KEY_EVENTS_INFO : CLICKS_INFO,
      },
      people?.clicked,
      people,
      projectId,
      filters,
    ),
    flowTile(
      { id: "signups", label: "Signups", info: SIGNUPS_INFO },
      people?.signedUp,
      people,
      projectId,
      filters,
    ),
  );
  const signedUp = people?.signedUp;
  const unknown = signedUp?.metrics.find((m) => m.key === "unknown_share");
  const signupsTile = tiles.at(-1);
  if (
    signupsTile &&
    !filters.channel &&
    !filtered &&
    signedUp?.value &&
    unknown?.value != null
  ) {
    signupsTile.compareText =
      unknown.value >= 1
        ? "None credited to a click"
        : `${fmtPercent(1 - unknown.value)} credited to a click`;
  }
  const marks = marksOf(sources, "posthog_traffic");
  for (const tile of tiles) tile.source = marks;

  const showMode =
    selected === "visits" && !filters.channel && !filters.country;
  return (
    <KpiBoard
      label="Traffic"
      compareText={`vs prior ${days}d`}
      tiles={tiles}
      selected={selected}
      onSelect={select}
    >
      {/* The chart's legend is not drawn while it loads: hold its line. */}
      {overview ? null : <div className="o-hub-traffic-legend-ghost" />}
      {/* Always there, so switching tiles moves nothing. */}
      <div
        className="o-hub-traffic-mode"
        data-hidden={showMode ? undefined : ""}
      >
        <Seg
          size="sm"
          label="Channel mix as"
          value={mode}
          onChange={setMode}
          options={[
            { value: "count", label: "Visits" },
            { value: "share", label: "Share" },
          ]}
        />
      </div>
    </KpiBoard>
  );
}

function buildTiles(
  overview: TrafficOverview,
  filters: TrafficFilters,
  mode: Mode,
  previousLabel: string,
): KpiTile[] {
  const partial = previousIsPartial(overview);
  const country = filters.country ? overview.country : null;
  const visits = country
    ? {
        current: sum(country.daily.map((d) => d.sessions)),
        previous: sum(country.previousDaily.map((d) => d.sessions)),
      }
    : sessionTotals(overview, filters.channel);
  const visitsTile: KpiTile = {
    id: "visits",
    label: "Visits",
    value: visits.current,
    delta: { ...visits, better: "up", partial },
    info: VISITS_INFO,
    trend: visitsTrend(overview, filters, mode, previousLabel),
  };

  const visitorDays = country
    ? country.daily.map((d) => ({ date: d.date, value: d.visitors }))
    : overview.daily.map((d) => ({ date: d.date, value: d.visitors }));
  const visitorsBefore = country
    ? country.previousDaily.map((d) => d.visitors)
    : overview.previousDaily.map((d) => d.visitors);
  const noVisitors = !country && overview.daily[0]?.visitors == null;
  // The overview's visitors are already of the filtered channel.
  const visitorsTile: KpiTile = noVisitors
    ? {
        id: "visitors",
        label: "Visitors",
        value: null,
        state: "noData",
        reason: "Not synced yet",
        info: VISITORS_INFO,
      }
    : {
        id: "visitors",
        label: "Visitors",
        value: sum(visitorDays.map((d) => d.value)),
        delta: {
          current: sum(visitorDays.map((d) => d.value)),
          previous: sum(visitorsBefore),
          better: "up",
          partial,
        },
        info: VISITORS_INFO,
        trend: {
          series: [
            {
              key: "visitors",
              label: "Visitors",
              color: "var(--o-chart-1)",
            },
          ],
          points: singlePoints("visitors", visitorDays, visitorsBefore),
          previousLabel,
        },
      };

  const aiTile = buildAiTile(overview, filters, visitsTile, previousLabel);
  return [visitsTile, visitorsTile, aiTile];
}

/** AI visits: the Visits tile under the AI channel filter, nothing under
 *  another channel's, the country's AI visits under a country filter
 *  alone (picking it adds the AI filter, which brings their days). */
function buildAiTile(
  overview: TrafficOverview,
  filters: TrafficFilters,
  visitsTile: KpiTile,
  previousLabel: string,
): KpiTile {
  const base = {
    id: "ai",
    label: "AI visits",
    info: AI_INFO,
    color: channelColor(AI_CHANNEL),
  };
  if (filters.channel === AI_CHANNEL) {
    return { ...visitsTile, ...base };
  }
  if (filters.channel) {
    return {
      ...base,
      value: null,
      state: "noData",
      reason: `Filtered to ${channelLabel(filters.channel)}`,
    };
  }
  const partial = previousIsPartial(overview);
  const series = [
    { key: "ai", label: "AI visits", color: channelColor(AI_CHANNEL) },
  ];
  if (filters.country) {
    const row = overview.country?.channels.find(
      (entry) => entry.channel === AI_CHANNEL,
    );
    const ai = { current: row?.sessions ?? 0, previous: row?.previous ?? 0 };
    return {
      ...base,
      value: ai.current,
      delta: { ...ai, better: "up", partial },
      trend: { series, points: [], loading: true, previousLabel },
    };
  }
  const ai = sessionTotals(overview, AI_CHANNEL);
  const all = sessionTotals(overview, null);
  const aiDays = channelDays(overview, AI_CHANNEL);
  return {
    ...base,
    value: ai.current,
    delta: { ...ai, better: "up", partial },
    compareText:
      all.current > 0
        ? `${fmtPercent(ai.current / all.current)} of visits`
        : undefined,
    trend: {
      series,
      points: singlePoints("ai", aiDays.current, aiDays.previous),
      previousLabel,
    },
  };
}
