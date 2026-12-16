import { useState } from "react";
import { Seg } from "@/client/components/optic";
import { AI_CHANNEL, type TrafficRange } from "@/types/schemas/hub-traffic";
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
// it is not split that way.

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

/** Why a tile has no number under the screen's filters, or null. */
function notSplit(filters: TrafficFilters): string | null {
  if (filters.country) return "Not split by country";
  if (filters.channel) return "Not split by channel";
  return null;
}

/** Clicks or signups as the flow counts them, as a tile. */
function flowTile(
  base: Pick<KpiTile, "id" | "label" | "info">,
  step: FlowStep | undefined,
  people: FlowPeople | null | undefined,
  projectId: string,
  filtered: string | null,
): KpiTile {
  if (people === undefined) return { ...base, value: null, state: "loading" };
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
  return {
    ...base,
    value: step.value,
    delta: {
      current: step.value,
      previous: step.previous,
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
}: {
  projectId: string;
  /** The connected sources, for the tiles' marks. */
  sources: HubSource[];
  overview: TrafficOverview | undefined;
  people: FlowPeople | null | undefined;
  days: TrafficRange;
  filters: TrafficFilters;
}) {
  const [selected, setSelected] = useState("visits");
  const [mode, setMode] = useState<Mode>("count");
  const previousLabel = `Previous ${days} days`;
  const filtered = notSplit(filters);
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
      filtered,
    ),
    flowTile(
      { id: "signups", label: "Signups", info: SIGNUPS_INFO },
      people?.signedUp,
      people,
      projectId,
      filtered,
    ),
  );
  const signedUp = people?.signedUp;
  const unknown = signedUp?.metrics.find((m) => m.key === "unknown_share");
  const signupsTile = tiles.at(-1);
  if (signupsTile && !filtered && signedUp?.value && unknown?.value != null) {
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
      onSelect={setSelected}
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
  const visitorsTile: KpiTile =
    filters.channel && !country
      ? {
          id: "visitors",
          label: "Visitors",
          value: null,
          state: "noData",
          reason: "Not split by channel",
          info: VISITORS_INFO,
        }
      : noVisitors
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

  const ai = sessionTotals(overview, AI_CHANNEL);
  const all = sessionTotals(overview, null);
  const aiDays = channelDays(overview, AI_CHANNEL);
  const filtered = notSplit(filters);
  const aiTile: KpiTile = filtered
    ? {
        id: "ai",
        label: "AI visits",
        value: null,
        state: "noData",
        reason: filtered,
        info: AI_INFO,
      }
    : {
        id: "ai",
        label: "AI visits",
        value: ai.current,
        delta: { ...ai, better: "up", partial },
        compareText:
          all.current > 0
            ? `${fmtPercent(ai.current / all.current)} of visits`
            : undefined,
        info: AI_INFO,
        color: channelColor(AI_CHANNEL),
        trend: {
          series: [
            { key: "ai", label: "AI visits", color: channelColor(AI_CHANNEL) },
          ],
          points: singlePoints("ai", aiDays.current, aiDays.previous),
          previousLabel,
        },
      };
  return [visitsTile, visitorsTile, aiTile];
}
