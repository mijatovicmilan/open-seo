// Seenly growth hub (fork feature, see FORK-CHANGES.md): who a visit or a
// crawl comes from, classified through the operator records in
// trafficOperators.ts (sources and licences listed there).

import { TRAFFIC_OPERATORS, type BotRole } from "./trafficOperators";

export type { BotRole };

/** Bots no operator above claims, matched by the generic tokens most
 *  crawlers carry (crawler-user-agents' catch-all). */
export const OTHER_OPERATOR_ID = "other";
/** Undeclared bots that look like AI (an AI category or hint) but that no
 *  list ties to an operator. */
export const PROBABLY_AI_OPERATOR = "probably_ai";
/** Uptime monitors (Better Stack, Sentry's uptime checks): they hit the
 *  same few paths all day, so page-level crawler numbers leave them out. */
export const MONITORING_OPERATOR = "monitoring";
const GENERIC_BOT = /bot\b|bot\/|crawl|spider|slurp|fetcher|scraper|headless/i;

export type UserAgentMatch = {
  operator: string;
  agent: string;
  role: BotRole;
};

/** The operator, agent and role behind a user agent; null for a browser
 *  (or anything that does not say it is a bot). */
export function classifyUserAgent(
  userAgent: string | null | undefined,
): UserAgentMatch | null {
  if (!userAgent) return null;
  for (const operator of TRAFFIC_OPERATORS) {
    for (const candidate of operator.agents) {
      if (candidate.pattern.test(userAgent)) {
        return {
          operator: operator.id,
          agent: candidate.name,
          role: candidate.role,
        };
      }
    }
  }
  if (GENERIC_BOT.test(userAgent)) {
    return {
      operator: OTHER_OPERATOR_ID,
      agent: "Other bot",
      role: "undeclared",
    };
  }
  return null;
}

export type ReferrerMatch = {
  operator: string;
  kind: "ai_assistant" | "search";
};

function hostOf(referrer: string): string | null {
  const value = referrer.trim().toLowerCase();
  if (!value) return null;
  try {
    const url = new URL(value.includes("://") ? value : `https://${value}`);
    return url.hostname.replace(/\.$/, "").replace(/^www\./, "");
  } catch {
    return null;
  }
}

function hostMatches(host: string, entry: string): boolean {
  if (entry.endsWith(".*")) {
    const base = entry.slice(0, -2);
    // google.com, google.co.uk, news.google.de
    return new RegExp(
      `(^|\\.)${base.replace(/\./g, "\\.")}\\.[a-z.]{2,}$`,
    ).test(host);
  }
  return host === entry || host.endsWith(`.${entry}`);
}

/** Who sent a visit, from its referrer URL or host. AI assistants are
 *  checked before search pages (gemini.google.com is not Google Search). */
export function classifyReferrer(
  referrer: string | null | undefined,
): ReferrerMatch | null {
  const host = referrer ? hostOf(referrer) : null;
  if (!host) return null;
  for (const operator of TRAFFIC_OPERATORS) {
    if (operator.aiReferrers.some((entry) => hostMatches(host, entry))) {
      return { operator: operator.id, kind: "ai_assistant" };
    }
  }
  for (const operator of TRAFFIC_OPERATORS) {
    if (operator.searchReferrers.some((entry) => hostMatches(host, entry))) {
      return { operator: operator.id, kind: "search" };
    }
  }
  return null;
}

/** The AI operator a utm_source names, or null. */
export function classifyUtmSource(
  utmSource: string | null | undefined,
): string | null {
  const value = utmSource?.trim().toLowerCase();
  if (!value) return null;
  return (
    TRAFFIC_OPERATORS.find((operator) => operator.utmSources.includes(value))
      ?.id ?? null
  );
}

export function operatorLabel(id: string): string {
  if (id === OTHER_OPERATOR_ID) return "Other bots";
  if (id === PROBABLY_AI_OPERATOR) return "Unknown operator";
  return TRAFFIC_OPERATORS.find((operator) => operator.id === id)?.label ?? id;
}
