import { normalizeHost } from "@/shared/hubPath";
import { HUB_TRAFFIC_DIMENSIONS } from "@/shared/hubEnums";
import type {
  TrafficDimension,
  TrafficDimRow,
} from "../breakdowns/BreakdownsRepository";
import { classifyVisit, onProjectHost } from "./trafficRows";

// Seenly growth hub, Traffic (fork feature, see FORK-CHANGES.md): turns
// DIMS_QUERY's rows into hub_traffic_dims_daily rows, with the same host
// rule and channels as the sessions (the site itself, not its subdomains).

export type DimSessionRow = {
  date: string;
  host: string | null;
  /** PostHog's $channel_type, and the referrer and utm_source when they
   *  could name an AI assistant. */
  channel: string | null;
  referringDomain: string | null;
  utmSource: string | null;
  dimension: string;
  value: string | null;
  sessions: number;
  visitors: number;
};

const isDimension = (value: string): value is TrafficDimension =>
  (HUB_TRAFFIC_DIMENSIONS as readonly string[]).includes(value);

/** One spelling per value: ISO-2 upper case for countries, a bare host
 *  for referrers ("" for direct), trimmed text otherwise; "" is unknown. */
function normalizeValue(dimension: TrafficDimension, value: string | null) {
  const text = value?.trim() ?? "";
  if (dimension === "country") {
    return /^[a-z]{2}$/i.test(text) ? text.toUpperCase() : "";
  }
  if (dimension === "referrer") {
    return text === "$direct" ? "" : (normalizeHost(text) ?? "");
  }
  if (dimension === "utm_source") return text.toLowerCase();
  return text;
}

/** Sums PostHog's (day, host, channel, dimension, value) groups into one
 *  row per (day, dimension, value, hub channel) on the site's host. Visitors are summed across
 *  hosts and spellings that fold together, as foldTrafficRows does. */
export function foldDimRows(
  rows: readonly DimSessionRow[],
  domain: string | null,
): TrafficDimRow[] {
  const out = new Map<string, TrafficDimRow>();
  for (const row of rows) {
    if (!isDimension(row.dimension) || !onProjectHost(row.host, domain)) {
      continue;
    }
    const dimension = row.dimension;
    const value = normalizeValue(dimension, row.value);
    const { channel } = classifyVisit(row);
    const key = [row.date, dimension, value, channel].join("\u0000");
    const current = out.get(key);
    if (current) {
      current.sessions += row.sessions;
      current.visitors += row.visitors;
    } else {
      out.set(key, {
        date: row.date,
        dimension,
        value,
        channel,
        sessions: row.sessions,
        visitors: row.visitors,
      });
    }
  }
  return [...out.values()];
}
