import { normalizeHost, normalizePath } from "@/shared/hubPath";
import { classifyReferrer, classifyUtmSource } from "@/shared/trafficSources";
import { AI_CHANNEL, UNKNOWN_CHANNEL } from "@/types/schemas/hub-traffic";

// Seenly growth hub, Traffic (fork feature, see FORK-CHANGES.md): turns
// PostHog's HogQL rows into hub rows. PostHog's $channel_type is kept,
// except that a visit the source registry knows came from an AI assistant
// (by referrer, then by utm_source) is "AI Assistant", whatever PostHog
// called it.

export type VisitChannel = { channel: string; source: string };

/** The hub channel and source (registry operator id, or "") of a visit. */
export function classifyVisit(input: {
  channel: string | null;
  referringDomain: string | null;
  utmSource: string | null;
}): VisitChannel {
  const referrer =
    input.referringDomain && input.referringDomain !== "$direct"
      ? input.referringDomain
      : null;
  const byReferrer = classifyReferrer(referrer);
  const aiOperator =
    byReferrer?.kind === "ai_assistant"
      ? byReferrer.operator
      : classifyUtmSource(input.utmSource);
  if (aiOperator) return { channel: AI_CHANNEL, source: aiOperator };
  const channel = input.channel?.trim() || UNKNOWN_CHANNEL;
  // PostHog's own AI channel ("AI", or a custom "AI assistants" rule) for
  // an assistant the registry does not list.
  if (/^ai\b/i.test(channel)) return { channel: AI_CHANNEL, source: "" };
  return { channel, source: byReferrer?.operator ?? "" };
}

/** True when a host belongs to the project's site: the domain itself (with
 *  or without www). Subdomains are other sites (an app, a blog) whose paths
 *  would collide with the site's. A missing host or domain passes. */
export function onProjectHost(
  host: string | null,
  domain: string | null,
): boolean {
  const site = normalizeHost(domain);
  const seen = normalizeHost(host);
  return !site || !seen || seen === site;
}

export type TrafficSessionRow = {
  date: string;
  host: string | null;
  landing: string | null;
  channel: string | null;
  referringDomain: string | null;
  utmSource: string | null;
  sessions: number;
  visitors: number;
};

export type TrafficDailyRow = {
  date: string;
  path: string;
  channel: string;
  source: string;
  sessions: number;
  visitors: number;
};

/** Sums PostHog's (day, landing page, channel, referrer, utm_source) groups
 *  into hub rows (day, path, channel, source). Visitors are summed across
 *  the referrers that fold into one row, so a visitor who landed on the
 *  same page from two referrers on one day counts twice. Rows off the
 *  site's host, or without a usable landing page, are left out. */
export function foldTrafficRows(
  rows: readonly TrafficSessionRow[],
  domain: string | null,
): TrafficDailyRow[] {
  const out = new Map<string, TrafficDailyRow>();
  for (const row of rows) {
    if (!onProjectHost(row.host, domain)) continue;
    const path = normalizePath(row.landing);
    if (!path) continue;
    const { channel, source } = classifyVisit(row);
    const key = [row.date, path, channel, source].join("\u0000");
    const current = out.get(key);
    if (current) {
      current.sessions += row.sessions;
      current.visitors += row.visitors;
    } else {
      out.set(key, {
        date: row.date,
        path,
        channel,
        source,
        sessions: row.sessions,
        visitors: row.visitors,
      });
    }
  }
  return [...out.values()];
}
