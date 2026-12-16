import type { FlowStepId } from "@/types/schemas/hub-flow";
import type { Flow, FlowStep } from "../flow/flowQueries";
import type { KpiTile } from "../viz/KpiBoard";
import type { TrendPoint } from "../viz/TrendChart";
import { fmtCount, fmtDay } from "../viz/format";
import type { DaySeries } from "./overviewQueries";

// Seenly growth hub, dashboard overview (fork feature, see
// FORK-CHANGES.md): the headline tiles. Each number is the Flow's (same
// query, same days, same change rule), its sparkline and trend the
// overview's daily series. A tile without a number says so in a few words
// and links to the fix; the long reason sits behind its (i).
// overviewHealth.ts has what is missing and every source's health.

/** The dashboard's range, as its Search panel's: the last 28 days against
 *  the 28 before. */
export const OVERVIEW_DAYS = 28;

/** One of the flow's eight steps (it always has all of them). */
export function stepOf(flow: Flow, id: FlowStepId): FlowStep {
  const step = flow.steps.find((entry) => entry.id === id);
  if (!step) throw new Error(`The flow has no ${id} step.`);
  return step;
}

const metricOf = (step: FlowStep, key: string) =>
  step.metrics.find((metric) => metric.key === key) ?? null;

/** The flow's note when a source's data starts inside the previous range
 *  (withPartialNotes in flowModel.ts). */
const PARTIAL_NOTE =
  /^(.+) starts on (\d{4}-\d{2}-\d{2}): the previous range is only partly covered\.$/;

/** The sources whose data starts inside the previous range, and since
 *  when: "Crawler data starts Nov 15". Their changes read high. */
export function partialStarts(flow: Flow): string[] {
  const out = new Set<string>();
  for (const step of flow.steps) {
    for (const note of step.notes) {
      const match = PARTIAL_NOTE.exec(note);
      if (match) out.add(`${match[1]} starts ${fmtDay(match[2] ?? "")}`);
    }
  }
  return [...out];
}

export const SOURCE_ANCHOR: Record<string, string> = {
  search_console: "#search-console",
  bing: "#bing-webmaster",
};

/** "5m ago", "15h ago", "3d ago". */
function ago(iso: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (minutes < 60) return minutes < 1 ? "just now" : `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

/** "PostHog · 15h ago": the step's first connected source and the age of
 *  its stalest one. */
function freshness(step: FlowStep, ids?: string[]): string | null {
  const synced = step.sources.filter(
    (source) =>
      source.connected &&
      source.lastSuccessAt &&
      (!ids || ids.includes(source.id)),
  );
  const first = synced[0];
  if (!first) return null;
  const stalest = synced.reduce((a, b) =>
    (a.lastSuccessAt ?? "") <= (b.lastSuccessAt ?? "") ? a : b,
  );
  const name = SHORT_NAMES[first.id] ?? first.label;
  const more = synced.length > 1 ? ` +${synced.length - 1}` : "";
  return `${name}${more} · ${ago(stalest.lastSuccessAt ?? "")}`;
}

const SHORT_NAMES: Record<string, string> = {
  posthog: "PostHog",
  posthog_traffic: "PostHog",
  search_console: "GSC",
  cloudflare: "Cloudflare",
  url_inspection: "Inspection",
  sitemap: "Sitemap",
};

/** The daily series as trend points, the range before as the grey line. */
function trendPoints(series: DaySeries): TrendPoint[] {
  const last = series.dates.length - series.partialDays;
  return series.dates.map((date, index) => ({
    date,
    values: { v: series.current[index] ?? 0 },
    previous: series.previous[index] ?? 0,
    partial: index >= last,
  }));
}

function trendOf(
  series: DaySeries | null | undefined,
  label: string,
  color: string,
): Pick<KpiTile, "spark" | "trend"> {
  if (!series) return {};
  return {
    spark: series.current,
    trend: {
      points: trendPoints(series),
      series: [{ key: "v", label, color }],
      previousLabel: `Previous ${OVERVIEW_DAYS} days`,
    },
  };
}

/** A tile with no number: a short state and its fix; the full reason
 *  goes behind the (i). */
function emptyTile(
  base: Pick<KpiTile, "id" | "label">,
  empty: NonNullable<FlowStep["empty"]>,
  needHref: (href: string) => string,
): KpiTile {
  if (empty.href) {
    return {
      ...base,
      value: null,
      state: "notConnected",
      cta: { label: shortFix(empty.fix), href: needHref(empty.href) },
      info: `${empty.reason} ${empty.fix}.`,
    };
  }
  return {
    ...base,
    value: null,
    state: "noData",
    reason: "Waiting for data",
    info: `${empty.reason} ${empty.fix}.`,
  };
}

/** "Connect Paddle or RevenueCat" → "Connect billing"; "Set up signup
 *  attribution" stays. Keeps the tile to a few words. */
function shortFix(fix: string): string {
  if (/paddle|revenuecat/i.test(fix)) return "Connect billing";
  if (/app store|google play/i.test(fix)) return "Connect a store";
  return fix.length > 26 ? "Set up" : fix;
}

/** "279 impr. · Dec 14": the impressions and the newest day Search
 *  Console reported. */
function searchFooter(shown: FlowStep): string {
  const through = shown.sources.find(
    (source) => source.id === "search_console",
  )?.dataThrough;
  const impressions = `${fmtCount(shown.value)} impr.`;
  return through ? `${impressions} · to ${fmtDay(through)}` : impressions;
}

const sum = (values: (number | null | undefined)[]) =>
  values.reduce<number>((total, value) => total + (value ?? 0), 0);

const TILE_COLORS = {
  visits: "var(--o-chart-1)",
  search: "var(--o-chart-3)",
  ai: "var(--o-chart-7)",
  signups: "var(--o-chart-5)",
  indexed: "var(--o-chart-4)",
  paying: "var(--o-chart-5)",
} as const;

type OverviewSeries = {
  visits: DaySeries;
  aiVisits: DaySeries;
  aiReads: DaySeries;
  signups: DaySeries;
  paying: DaySeries;
  clicks: DaySeries | null;
};

/** The six headline tiles, in reading order. `series` is null while the
 *  daily numbers load (the tiles show without sparklines meanwhile). */
export function overviewTiles(
  flow: Flow,
  series: OverviewSeries | null,
  needHref: (href: string) => string,
): KpiTile[] {
  const found = stepOf(flow, "found");
  const indexed = stepOf(flow, "indexed");
  const shown = stepOf(flow, "shown");
  const visited = stepOf(flow, "visited");
  const signedUp = stepOf(flow, "signed_up");
  const paying = stepOf(flow, "paying");

  const visits: KpiTile = visited.empty
    ? emptyTile({ id: "visits", label: "Visits" }, visited.empty, needHref)
    : {
        id: "visits",
        label: "Visits",
        value: visited.value,
        delta: {
          current: visited.value,
          previous: visited.previous,
          better: "up",
          partial: visited.partial,
        },
        info: `Sessions that landed on the site (PostHog), ${fmtCount(visited.byChannel?.current.ai ?? 0)} from AI assistants.`,
        footer: freshness(visited),
        color: TILE_COLORS.visits,
        ...trendOf(series?.visits, "Visits", TILE_COLORS.visits),
      };

  const clickKeys = ["google_clicks", "bing_clicks"];
  const clicks = (pick: "value" | "previous") =>
    sum(clickKeys.map((key) => metricOf(shown, key)?.[pick]));
  const search: KpiTile = shown.empty
    ? emptyTile({ id: "search", label: "Search clicks" }, shown.empty, needHref)
    : {
        id: "search",
        label: "Search clicks",
        value: clicks("value"),
        delta: {
          current: clicks("value"),
          previous: clicks("previous"),
          better: "up",
          partial: shown.partial,
        },
        info: `Google and Bing search clicks up to Google's newest final day, the Search panel's days (search engines report a few days late). ${fmtCount(shown.value)} search impressions.`,
        footer: searchFooter(shown),
        color: TILE_COLORS.search,
        ...trendOf(series?.clicks, "Search clicks", TILE_COLORS.search),
      };

  const aiKinds = ["training", "ai_search", "user_fetch"];
  const aiReads = (pick: "value" | "previous") =>
    sum(aiKinds.map((kind) => metricOf(found, `requests_${kind}`)?.[pick]));
  const ai: KpiTile = found.empty
    ? emptyTile({ id: "ai", label: "AI reads" }, found.empty, needHref)
    : {
        id: "ai",
        label: "AI reads",
        value: aiReads("value"),
        delta: {
          current: aiReads("value"),
          previous: aiReads("previous"),
          better: "up",
          partial: found.partial,
        },
        info: `Requests from AI crawlers: training, AI search and fetches for a user (Cloudflare, uptime monitors left out). ${fmtCount(metricOf(found, "pages_ai")?.value ?? 0)} pages read by AI crawlers.`,
        footer: freshness(found),
        color: TILE_COLORS.ai,
        ...trendOf(series?.aiReads, "AI reads", TILE_COLORS.ai),
      };

  const signups: KpiTile = signedUp.empty
    ? emptyTile({ id: "signups", label: "Signups" }, signedUp.empty, needHref)
    : {
        id: "signups",
        label: "Signups",
        value: signedUp.value,
        delta: {
          current: signedUp.value,
          previous: signedUp.previous,
          better: "up",
          partial: signedUp.partial,
        },
        info: "Accounts created (the app's account_created event), credited to the click that led to them.",
        footer: freshness(signedUp),
        color: TILE_COLORS.signups,
        ...trendOf(series?.signups, "Signups", TILE_COLORS.signups),
      };

  const sitemap = metricOf(indexed, "sitemap_pages")?.value ?? null;
  const index: KpiTile = indexed.empty
    ? emptyTile({ id: "indexed", label: "Indexed" }, indexed.empty, needHref)
    : {
        id: "indexed",
        label: "Indexed",
        value: indexed.value,
        compareText:
          sitemap !== null ? `of ${fmtCount(sitemap)} in sitemap` : "Today",
        info: "Sitemap pages Google has indexed today (URL Inspection). Index state has no history, so no change.",
        footer: freshness(indexed, ["url_inspection"]),
        color: TILE_COLORS.indexed,
      };

  const pay: KpiTile = paying.empty
    ? emptyTile({ id: "paying", label: "Paying" }, paying.empty, needHref)
    : {
        id: "paying",
        label: "Paying",
        value: paying.value,
        delta: {
          current: paying.value,
          previous: paying.previous,
          better: "up",
          partial: paying.partial,
        },
        info: `New subscriptions in the range${paying.testData ? ". Test data: the billing source reads its sandbox" : ""}. Revenue and active subscriptions are on Revenue.`,
        footer: paying.testData
          ? `Sandbox · ${freshness(paying) ?? ""}`
          : freshness(paying),
        color: TILE_COLORS.paying,
        ...trendOf(series?.paying, "New subscriptions", TILE_COLORS.paying),
      };

  return [visits, search, ai, signups, index, pay];
}
