import { sort } from "remeda";
import type {
  HUB_INSIGHT_SEVERITIES,
  HUB_INSIGHT_STATUSES,
} from "@/shared/hubEnums";
import type {
  BingState,
  GoogleState,
  NotMeantToRank,
} from "../index/pageStatus";
import { addDays } from "../hubDb";
import type { DaySeries } from "./changeRead";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): the
// inbox's rules and the insights' lifecycle. The rules read one snapshot
// of the joined page facts and return candidates with stable keys; the
// plan turns them into inserts, updates and clears so the owner's choice
// survives the next run. Every insight names the sources its numbers come
// from, and one that claims a cause names at least two.

export const INSIGHT_KINDS = [
  "ai_unvisited",
  "not_indexed",
  "bing_not_google",
  "bot_errors",
  "clicks_drop",
  "converts_low_traffic",
  "unseen",
] as const;
export type InsightKind = (typeof INSIGHT_KINDS)[number];
export type InsightSeverity = (typeof HUB_INSIGHT_SEVERITIES)[number];
export type InsightStatus = (typeof HUB_INSIGHT_STATUSES)[number];

/** Source names as the screens show them. */
export const SOURCE = {
  sitemap: "Sitemap",
  cloudflare: "Cloudflare",
  inspection: "URL Inspection",
  bing: "Bing Webmaster Tools",
  search: "Search Console",
  traffic: "PostHog",
} as const;

export type InsightEvidence = {
  sources: string[];
  facts: { label: string; value: string | number }[];
  /** A site-wide insight's pages with their count, highest first. */
  pages?: { path: string; value: number }[];
};

export type InsightCandidate = {
  key: string;
  kind: InsightKind;
  /** Null for a site-wide insight (its pages are in the evidence). */
  path: string | null;
  title: string;
  body: string;
  severity: InsightSeverity;
  /** 0-100: what acting on it is worth. */
  value: number;
  /** 1 quick fix, 2 some work, 3 a rewrite. */
  effort: 1 | 2 | 3;
  evidence: InsightEvidence;
};

export type RulePage = {
  path: string;
  inSitemap: boolean;
  /** When the sitemap first listed it (ISO), null when it never did. */
  listedSince: string | null;
  google: GoogleState;
  notMeantToRank: NotMeantToRank | null;
  reason: { key: string; label: string; fix: string } | null;
  bing: BingState;
  /** AI crawler requests (training, AI search, user fetch, probably AI)
   *  in the last 28 days (the days with crawler data among them), and the
   *  busiest of those bots. */
  aiCrawls: number;
  aiBots: string[];
  /** Crawler requests in the last 7 days, the 4xx and 5xx among them, and
   *  the bots that got them. */
  crawls7: number;
  errors7: { "4xx": number; "5xx": number };
  errorBots: string[];
  /** Visits from AI assistants in the last 90 days. */
  aiVisits90: number;
  /** Visits and credited signups in the last 28 days. */
  sessions: number;
  signups: number;
  /** Sources that ever saw the page (crawled, shown, visited). */
  seenBy: string[];
};

export type RuleAnnotation = {
  date: string;
  path: string | null;
  title: string;
  /** The source's name ("Sentry", "Chrome UX Report"). */
  source: string;
};

export type RuleInput = {
  now: Date;
  connected: Record<keyof typeof SOURCE, boolean>;
  pages: readonly RulePage[];
  /** Search Console clicks per path and day. */
  searchClicks: ReadonlyMap<string, DaySeries>;
  /** Search Console's newest final day; null without history. */
  searchThrough: string | null;
  /** How many of the last 28 days have crawler data: fewer while a new
   *  Cloudflare zone is still being backfilled. */
  crawlDays: number;
  annotations: readonly RuleAnnotation[];
};

// AI bots that read a page every few days, not one weekly sitemap sweep,
// judged over at least a week of crawler data.
const MIN_AI_CRAWLS = 10;
const MIN_CRAWL_DAYS = 7;
// The site-wide AI insight names its busiest pages inline and keeps this
// many in its evidence; Discovery's filter lists the rest.
const AI_PAGES_INLINE = 3;
const AI_PAGES_LISTED = 100;
const MIN_BOT_ERRORS = 3;
const MIN_ERROR_SHARE = 0.1;
// A drop is two 14-day windows; it must hold on the last two days and
// lose at least 10 clicks and 30% of at least 20.
const DROP_WINDOW = 14;
const DROP_HOLD_DAYS = 2;
const DROP_MIN_BASE = 20;
const DROP_MIN_LOST = 10;
const DROP_MIN_SHARE = 0.3;
const MIN_SIGNUPS = 2;
const UNSEEN_AFTER_DAYS = 14;
const DAY_MS = 86_400_000;

const list = (items: readonly string[]) =>
  items.length <= 2
    ? items.join(" and ")
    : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

const pct = (part: number, whole: number) =>
  whole > 0 ? `${Math.round((part / whole) * 100)}%` : "0%";

function sumWindow(series: DaySeries | undefined, end: string): number {
  let total = 0;
  for (let back = 0; back < DROP_WINDOW; back += 1) {
    total += series?.get(addDays(end, -back)) ?? 0;
  }
  return total;
}

/** Clicks in the 14 days to `end` and the 14 before, when they dropped
 *  enough to report. */
function dropAt(series: DaySeries | undefined, end: string) {
  const current = sumWindow(series, end);
  const previous = sumWindow(series, addDays(end, -DROP_WINDOW));
  const dropped =
    previous >= DROP_MIN_BASE &&
    previous - current >= DROP_MIN_LOST &&
    current <= previous * (1 - DROP_MIN_SHARE);
  return dropped ? { current, previous } : null;
}

/** AI bots read pages that no AI assistant sends visits to: one site-wide
 *  insight (its key never changes, so the owner's choice survives the page
 *  list changing), with the pages in its evidence. */
function aiUnvisited(input: RuleInput): InsightCandidate | null {
  if (!input.connected.cloudflare || !input.connected.traffic) return null;
  if (input.crawlDays < MIN_CRAWL_DAYS) return null;
  const read = sort(
    input.pages.filter(
      (page) =>
        !page.notMeantToRank &&
        page.aiCrawls >= MIN_AI_CRAWLS &&
        page.aiVisits90 === 0,
    ),
    (a, b) => b.aiCrawls - a.aiCrawls || a.path.localeCompare(b.path),
  );
  const top = read[0];
  if (!top) return null;
  const days = input.crawlDays;
  const count = read.length === 1 ? "1 page" : `${read.length} pages`;
  const botReads = new Map<string, number>();
  for (const page of read) {
    for (const bot of page.aiBots) {
      botReads.set(bot, (botReads.get(bot) ?? 0) + 1);
    }
  }
  const bots = sort(
    [...botReads],
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
  )
    .slice(0, 3)
    .map(([bot]) => bot);
  const inline = read
    .slice(0, AI_PAGES_INLINE)
    .map((page) => `${page.path} (${page.aiCrawls})`);
  const more = read.length - inline.length;
  return {
    key: "ai_unvisited",
    kind: "ai_unvisited",
    path: null,
    title: `AI bots read ${count}, but no one came from AI`,
    body: `${bots.length > 0 ? list(bots) : "AI bots"} read ${read.length === 1 ? "it" : "each"} at least ${MIN_AI_CRAWLS} times in ${days} days, but no visit in 90 days came from an AI assistant. Most read: ${inline.join(", ")}${more > 0 ? ` and ${more} more` : ""}. Put a direct answer near the top, keep facts in plain text, and give readers a reason to click through.`,
    severity: "info",
    value: Math.min(60, 15 + top.aiCrawls),
    effort: 2,
    evidence: {
      sources: [SOURCE.cloudflare, SOURCE.traffic],
      facts: [
        { label: "Pages", value: read.length },
        {
          label: `AI crawler requests to them, ${days} days`,
          value: read.reduce((sum, page) => sum + page.aiCrawls, 0),
        },
        { label: "Visits from AI assistants, 90 days", value: 0 },
      ],
      pages: read
        .slice(0, AI_PAGES_LISTED)
        .map((page) => ({ path: page.path, value: page.aiCrawls })),
    },
  };
}

/** Bing indexes it and Google does not: the content is fine for one
 *  engine, so Google's reason is the thing to fix. */
function bingNotGoogle(
  page: RulePage,
  input: RuleInput,
): InsightCandidate | null {
  if (!input.connected.inspection || !input.connected.bing) return null;
  if (page.notMeantToRank || page.google !== "not_indexed") return null;
  if (page.bing !== "indexed") return null;
  const reason = page.reason;
  return {
    key: `bing_not_google:${page.path}`,
    kind: "bing_not_google",
    path: page.path,
    title: `Bing shows ${page.path}, Google does not index it`,
    body: `Bing showed the page in its results, so it can rank. Google says: ${reason?.label ?? "not indexed"}. ${reason?.fix ?? ""}`.trim(),
    severity: "warn",
    value: 55,
    effort: 2,
    evidence: {
      sources: [SOURCE.bing, SOURCE.inspection],
      facts: [
        { label: "Bing", value: "Indexed (shown in results)" },
        { label: "Google", value: reason?.label ?? "Not indexed" },
      ],
    },
  };
}

const REASON_EFFORT: Record<string, 1 | 2 | 3> = {
  crawled_not_indexed: 3,
  duplicate_google_canonical: 2,
  discovered_not_indexed: 1,
  unknown_to_google: 1,
  duplicate_no_canonical: 1,
  robots_blocked: 1,
  not_found: 1,
  server_error: 2,
  redirect_error: 1,
  access_denied: 1,
};

function notIndexed(page: RulePage, input: RuleInput): InsightCandidate | null {
  if (!input.connected.inspection || !page.inSitemap) return null;
  if (page.notMeantToRank || page.google !== "not_indexed") return null;
  const reason = page.reason;
  if (!reason || reason.key === "other") return null;
  // Bing indexing it is the stronger story; that rule covers the page.
  if (input.connected.bing && page.bing === "indexed") return null;
  return {
    key: `not_indexed:${page.path}`,
    kind: "not_indexed",
    path: page.path,
    title: `${page.path} is not in Google: ${reason.label}`,
    body: reason.fix,
    severity: "bad",
    value: 45 + Math.min(25, page.sessions),
    effort: REASON_EFFORT[reason.key] ?? 2,
    evidence: {
      sources: [SOURCE.inspection, SOURCE.sitemap],
      facts: [
        { label: "Google's coverage state", value: reason.label },
        { label: "In the sitemap", value: "Yes" },
      ],
    },
  };
}

function botErrors(page: RulePage, input: RuleInput): InsightCandidate | null {
  if (!input.connected.cloudflare || !page.inSitemap) return null;
  const errors = page.errors7["4xx"] + page.errors7["5xx"];
  if (errors < MIN_BOT_ERRORS || errors < page.crawls7 * MIN_ERROR_SHARE) {
    return null;
  }
  const server = page.errors7["5xx"] > 0;
  return {
    key: `bot_errors:${page.path}`,
    kind: "bot_errors",
    path: page.path,
    title: `Crawlers get ${server ? "server errors" : "errors"} on ${page.path}`,
    body: `${errors} of ${page.crawls7} crawler requests in 7 days got ${server ? "a 5xx" : "a 4xx"} answer (${list(page.errorBots)}), on a page the sitemap lists. ${server ? "Find the failing request in the server logs and fix it." : "Make the page answer 200, or redirect it and take it out of the sitemap."}`,
    severity: server ? "bad" : "warn",
    value: 50 + Math.min(30, errors),
    effort: 1,
    evidence: {
      sources: [SOURCE.cloudflare, SOURCE.sitemap],
      facts: [
        {
          label: "4xx answers to crawlers, 7 days",
          value: page.errors7["4xx"],
        },
        {
          label: "5xx answers to crawlers, 7 days",
          value: page.errors7["5xx"],
        },
        { label: "Crawler requests, 7 days", value: page.crawls7 },
      ],
    },
  };
}

function clicksDrop(page: RulePage, input: RuleInput): InsightCandidate | null {
  const end = input.searchThrough;
  if (!input.connected.search || !end) return null;
  const series = input.searchClicks.get(page.path);
  // The drop must hold on each of the last days, not just the newest.
  let drop: { current: number; previous: number } | null = null;
  for (let back = DROP_HOLD_DAYS - 1; back >= 0; back -= 1) {
    drop = dropAt(series, addDays(end, -back));
    if (!drop) return null;
  }
  if (!drop) return null;
  const { current, previous } = drop;
  const start = addDays(end, -(DROP_WINDOW - 1));
  // A change around the start of the drop: this page's own first.
  const nearby = sort(
    input.annotations.filter(
      (note) =>
        (note.path === null || note.path === page.path) &&
        note.date >= addDays(start, -7) &&
        note.date <= end,
    ),
    (a, b) =>
      Number(b.path !== null) - Number(a.path !== null) ||
      b.date.localeCompare(a.date),
  );
  const cause = nearby[0];
  const lost = previous - current;
  const share = lost / previous;
  return {
    key: `clicks_drop:${page.path}`,
    kind: "clicks_drop",
    path: page.path,
    title: `${page.path} lost ${pct(lost, previous)} of its search clicks`,
    body: cause
      ? `Search clicks fell from ${previous} to ${current} in the 14 days to ${end}. It follows ${cause.title} on ${cause.date} (${cause.source}); open the page to read that change against comparable pages.`
      : `Search clicks fell from ${previous} to ${current} in the 14 days to ${end}, against the 14 before. No recorded change explains it: compare its queries and positions in Search Insights.`,
    severity: share >= 0.5 ? "bad" : "warn",
    value: Math.min(90, 20 + lost),
    effort: 2,
    evidence: {
      sources: cause ? [SOURCE.search, cause.source] : [SOURCE.search],
      facts: [
        { label: "Clicks, previous 14 days", value: previous },
        { label: "Clicks, last 14 days", value: current },
        ...(cause
          ? [{ label: "Change", value: `${cause.title} (${cause.date})` }]
          : []),
      ],
    },
  };
}

/** The site's visits, signups and the median page's visits. */
type Site = { sessions: number; signups: number; medianSessions: number };

function siteOf(pages: readonly RulePage[]): Site {
  const visited = sort(
    pages.filter((page) => page.sessions > 0).map((page) => page.sessions),
    (a, b) => a - b,
  );
  return {
    sessions: visited.reduce((sum, value) => sum + value, 0),
    signups: pages.reduce((sum, page) => sum + page.signups, 0),
    medianSessions: visited[Math.floor(visited.length / 2)] ?? 0,
  };
}

function convertsLowTraffic(
  page: RulePage,
  input: RuleInput,
  site: Site,
): InsightCandidate | null {
  if (!input.connected.traffic) return null;
  if (page.signups < MIN_SIGNUPS || page.sessions <= 0) return null;
  const { sessions, signups } = site;
  const siteRate = sessions > 0 ? signups / sessions : 0;
  const rate = page.signups / page.sessions;
  if (rate < siteRate * 2 || page.sessions > site.medianSessions) return null;
  return {
    key: `converts_low_traffic:${page.path}`,
    kind: "converts_low_traffic",
    path: page.path,
    title: `${page.path} converts but gets little traffic`,
    body: `${page.signups} signups from ${page.sessions} visits in 28 days (${pct(page.signups, page.sessions)}, the site converts ${pct(signups, sessions)}). Send it more visitors: link to it from your busiest pages and work on the search query it answers.`,
    severity: "good",
    value: Math.min(95, 50 + page.signups * 5),
    effort: 2,
    evidence: {
      sources: [SOURCE.traffic],
      facts: [
        { label: "Signups credited to it, 28 days", value: page.signups },
        { label: "Visits, 28 days", value: page.sessions },
        { label: "Site conversion", value: pct(signups, sessions) },
      ],
    },
  };
}

function unseen(page: RulePage, input: RuleInput): InsightCandidate | null {
  if (!input.connected.sitemap || !page.inSitemap || !page.listedSince) {
    return null;
  }
  if (page.notMeantToRank || page.seenBy.length > 0) return null;
  const checked = (
    [
      ["cloudflare", SOURCE.cloudflare],
      ["search", SOURCE.search],
      ["traffic", SOURCE.traffic],
      ["inspection", SOURCE.inspection],
      ["bing", SOURCE.bing],
    ] as const
  )
    .filter(([id]) => input.connected[id])
    .map(([, label]) => label);
  if (checked.length === 0) return null;
  const age = input.now.getTime() - Date.parse(page.listedSince);
  if (!(age >= UNSEEN_AFTER_DAYS * DAY_MS)) return null;
  const since = page.listedSince.slice(0, 10);
  return {
    key: `unseen:${page.path}`,
    kind: "unseen",
    path: page.path,
    title: `No source has ever seen ${page.path}`,
    body: `The sitemap has listed it since ${since}, yet ${list(checked)} have no crawl, impression or visit for it. Check that it loads, then link to it from a page that gets traffic.`,
    severity: "warn",
    value: 25,
    effort: 1,
    evidence: {
      sources: [SOURCE.sitemap, ...checked],
      facts: [
        { label: "In the sitemap since", value: since },
        { label: "Sources checked", value: checked.length },
      ],
    },
  };
}

const RULES = [
  bingNotGoogle,
  notIndexed,
  botErrors,
  clicksDrop,
  convertsLowTraffic,
  unseen,
];

/** Every rule over every page, and the site-wide ones, best value per
 *  effort first. */
export function runInsightRules(input: RuleInput): InsightCandidate[] {
  const site = siteOf(input.pages);
  const found = [
    aiUnvisited(input),
    ...input.pages.flatMap((page) =>
      RULES.map((rule) => rule(page, input, site)),
    ),
  ].filter((candidate): candidate is InsightCandidate => candidate !== null);
  return sort(found, (a, b) => rank(b) - rank(a) || a.key.localeCompare(b.key));
}

export const rank = (insight: { value: number; effort: number }) =>
  insight.value / Math.max(1, insight.effort);
