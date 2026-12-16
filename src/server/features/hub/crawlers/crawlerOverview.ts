import { sort } from "remeda";
import {
  MONITORING_OPERATOR,
  OTHER_OPERATOR_ID,
  operatorLabel,
  PROBABLY_AI_OPERATOR,
  type BotRole,
} from "@/shared/trafficSources";
import {
  AI_KINDS,
  CRAWLER_GROUPINGS,
  isAssetPath,
  KIND_LABEL,
  type CrawlerGrouping,
  type CrawlerKind,
  type CrawlerRange,
} from "@/types/schemas/hub-crawlers";
import { addDays, utcDay, utcDaysBefore } from "../hubDb";
import { HubRepository } from "../repositories/HubRepository";
import { InspectionRepository } from "../index/InspectionRepository";
import { CrawlersRepository } from "./CrawlersRepository";
import { crawlerStateSchema } from "./CrawlerSyncService";

// Seenly growth hub, Crawlers (fork feature, see FORK-CHANGES.md): what the
// Crawlers screen's numbers and charts show, for the last 7 or 28 UTC days
// up to today, against the days before. Uptime monitors are no crawlers:
// they are left out of everything and only counted in a note of their own.
// With a bot chosen, the numbers and charts are that bot's; the bot list
// keeps every bot so another can be picked.

const STATUS = ["2xx", "3xx", "4xx", "5xx"] as const;
type Status = (typeof STATUS)[number];
const SUBSETS = ["all", "ai", "search"] as const;
type Subset = (typeof SUBSETS)[number];
/** Operators and bots past this many share one "Other" series. */
const TOP = 5;
export const OTHER_SERIES = "__other";

/** A bot's group on the screens: its role, with undeclared bots split into
 *  the ones that look like AI and the rest. */
export function crawlerKind(role: BotRole, operator: string): CrawlerKind {
  if (role !== "undeclared") return role;
  return operator === PROBABLY_AI_OPERATOR ? "probably_ai" : "other";
}

/** AI reads, as the overview and Flow count them: the declared AI kinds.
 *  Bots that only look like AI are counted apart. */
function isAiRead(kind: CrawlerKind): boolean {
  return kind !== "probably_ai" && AI_KINDS.includes(kind);
}

type Row = Awaited<ReturnType<typeof CrawlersRepository.dailyRows>>[number];

type Totals = {
  requests: number;
  ai: number;
  probablyAi: number;
  search: number;
  errors: number;
  verified: number;
  /** Distinct pages (not assets) crawled. */
  pages: number;
};

function emptyTotals(): Totals {
  return {
    requests: 0,
    ai: 0,
    probablyAi: 0,
    search: 0,
    errors: 0,
    verified: 0,
    pages: 0,
  };
}

function inSubset(subset: Subset, kind: CrawlerKind): boolean {
  if (subset === "ai") return isAiRead(kind);
  if (subset === "search") return kind === "search_engine";
  return true;
}

/** Bots no list names (operator "other") go straight to the "Other"
 *  series, so it is not shown twice under two names. */
function groupKey(grouping: CrawlerGrouping, row: Row, kind: CrawlerKind) {
  if (grouping === "kind") return kind;
  if (row.operator === OTHER_OPERATOR_ID) return OTHER_SERIES;
  return grouping === "operator" ? row.operator : row.bot;
}

function groupLabel(grouping: CrawlerGrouping, key: string): string {
  if (key === OTHER_SERIES) return "Other";
  if (grouping === "kind") return KIND_LABEL[key as CrawlerKind] ?? key;
  return grouping === "operator" ? operatorLabel(key) : key;
}

function addTo(totals: Totals, row: Row, kind: CrawlerKind) {
  totals.requests += row.requests;
  if (isAiRead(kind)) totals.ai += row.requests;
  if (kind === "probably_ai") totals.probablyAi += row.requests;
  if (kind === "search_engine") totals.search += row.requests;
  if (row.statusClass === "4xx" || row.statusClass === "5xx") {
    totals.errors += row.requests;
  }
  if (row.verified) totals.verified += row.requests;
}

/** The first day with crawler data, and whether the sync still has older
 *  days to read (a new zone is backfilled over a few runs). */
async function getCoverage(projectId: string) {
  const [dataFrom, rows] = await Promise.all([
    CrawlersRepository.firstDate(projectId),
    HubRepository.listProjectConnectorRows(projectId),
  ]);
  const row = rows.find((entry) => entry.connector === "cloudflare");
  let state: unknown = null;
  try {
    state = row?.state ? JSON.parse(row.state) : null;
  } catch {
    // Written by the sync as JSON; anything else reads as nothing left.
  }
  const { olderDaysLeft } = crawlerStateSchema.parse(state ?? {});
  return { dataFrom, loading: (olderDaysLeft ?? 0) > 0 };
}

/** Days `from`..`to` inclusive, oldest first. */
function daysOf(from: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => addDays(from, index));
}

export async function getCrawlerOverview(
  projectId: string,
  days: CrawlerRange,
  bot: string | null,
  now = new Date(),
) {
  const range = { from: utcDaysBefore(now, days - 1), to: utcDay(now), days };
  const previous = {
    from: utcDaysBefore(now, days * 2 - 1),
    to: utcDaysBefore(now, days),
  };
  const [allRows, paths, pageCounts, sitePages, visits, coverage] =
    await Promise.all([
      CrawlersRepository.dailyRows(projectId, previous.from, range.to),
      CrawlersRepository.pathDays(projectId, previous.from, range.to, bot),
      CrawlersRepository.botPageCounts(projectId, range.from, range.to),
      InspectionRepository.listSitePages(projectId),
      CrawlersRepository.aiVisitsByOperator(projectId, range.from, range.to),
      getCoverage(projectId),
    ]);

  const monitors = { requests: 0, names: new Set<string>() };
  const rows: Row[] = [];
  for (const row of allRows) {
    if (row.operator !== MONITORING_OPERATOR) {
      rows.push(row);
    } else if (row.date >= range.from) {
      monitors.requests += row.requests;
      monitors.names.add(row.bot);
    }
  }
  const current = rows.filter((row) => row.date >= range.from);
  const chosen = bot ? rows.filter((row) => row.bot === bot) : rows;

  const dates = daysOf(range.from, days);
  const dayIndex = new Map(dates.map((date, index) => [date, index]));
  const bots = listBots(current, dates, pageCounts);
  const { series, shown } = pickSeries(
    chosen.filter((row) => row.date >= range.from),
  );

  // Per day of the range and of the period before it.
  const makeDay = () => ({
    ...emptyTotals(),
    status: { "2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0 } as Record<
      Status,
      number
    >,
    split: Object.fromEntries(
      SUBSETS.map((subset) => [
        subset,
        Object.fromEntries(CRAWLER_GROUPINGS.map((g) => [g, {}])),
      ]),
    ) as Record<Subset, Record<CrawlerGrouping, Record<string, number>>>,
  });
  const daily = dates.map((date) => ({ date, ...makeDay() }));
  const before = daysOf(previous.from, days).map(() => emptyTotals());
  const totals = emptyTotals();
  const previousTotals = emptyTotals();
  for (const row of chosen) {
    const kind = crawlerKind(row.role, row.operator);
    const index = dayIndex.get(row.date);
    if (index === undefined) {
      const back = before[dayDiff(previous.from, row.date)];
      if (back) addTo(back, row, kind);
      addTo(previousTotals, row, kind);
      continue;
    }
    const day = daily[index];
    addTo(day, row, kind);
    addTo(totals, row, kind);
    if (row.statusClass !== "1xx") day.status[row.statusClass] += row.requests;
    for (const subset of SUBSETS) {
      if (!inSubset(subset, kind)) continue;
      for (const grouping of CRAWLER_GROUPINGS) {
        const raw = groupKey(grouping, row, kind);
        const key = shown.has(`${subset}|${grouping}|${raw}`)
          ? raw
          : OTHER_SERIES;
        const split = day.split[subset][grouping];
        split[key] = (split[key] ?? 0) + row.requests;
      }
    }
  }

  // Distinct pages (assets left out), per day and over each period.
  const pagesNow = new Set<string>();
  const pagesBefore = new Set<string>();
  const perDay = new Map<string, number>();
  for (const entry of paths) {
    if (isAssetPath(entry.path)) continue;
    perDay.set(entry.date, (perDay.get(entry.date) ?? 0) + 1);
    (entry.date >= range.from ? pagesNow : pagesBefore).add(entry.path);
  }
  daily.forEach((day) => (day.pages = perDay.get(day.date) ?? 0));
  before.forEach((day, index) => {
    day.pages = perDay.get(addDays(previous.from, index)) ?? 0;
  });
  totals.pages = pagesNow.size;
  previousTotals.pages = pagesBefore.size;
  const listed = sitePages.filter((page) => page.inSitemap);
  const site = listed.length > 0 ? listed : sitePages;

  // Changes need the whole period before: a partly stored one (a new zone,
  // or the 28-day range against Cloudflare's 31 kept days) would read high.
  const { dataFrom } = coverage;
  const previousCovered = dataFrom !== null && dataFrom <= previous.from;
  return {
    range,
    previous: {
      ...previous,
      /** The period before is stored in full, so changes can be shown. */
      covered: previousCovered,
      totals: previousCovered ? previousTotals : null,
      daily: previousCovered ? before : null,
    },
    coverage,
    hasData: allRows.length > 0,
    bot,
    totals,
    sitemap: {
      pages: site.length,
      crawled: site.filter((page) => pagesNow.has(page.path)).length,
    },
    /** Uptime monitors' requests, left out of everything else. */
    monitors: {
      requests: monitors.requests,
      names: sort([...monitors.names], (a, b) => a.localeCompare(b)),
    },
    series,
    daily,
    bots,
    aiOperators: aiOperators(current, visits),
  };
}

function dayDiff(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

/** Every bot in the range, busiest first, with its days for a sparkline. */
function listBots(
  current: Row[],
  dates: string[],
  pageCounts: Map<string, number>,
) {
  const dayIndex = new Map(dates.map((date, index) => [date, index]));
  const bots = new Map<
    string,
    {
      bot: string;
      operator: string;
      operatorLabel: string;
      kind: CrawlerKind;
      requests: number;
      verified: number;
      errors: number;
      pages: number;
      lastSeen: string;
      daily: number[];
    }
  >();
  for (const row of current) {
    const entry = bots.get(row.bot) ?? {
      bot: row.bot,
      operator: row.operator,
      operatorLabel: operatorLabel(row.operator),
      kind: crawlerKind(row.role, row.operator),
      requests: 0,
      verified: 0,
      errors: 0,
      pages: pageCounts.get(row.bot) ?? 0,
      lastSeen: row.date,
      daily: dates.map(() => 0),
    };
    entry.requests += row.requests;
    if (row.verified) entry.verified += row.requests;
    if (row.statusClass === "4xx" || row.statusClass === "5xx") {
      entry.errors += row.requests;
    }
    if (row.date > entry.lastSeen) entry.lastSeen = row.date;
    const index = dayIndex.get(row.date);
    if (index !== undefined) entry.daily[index] += row.requests;
    bots.set(row.bot, entry);
  }

  return sort([...bots.values()], (a, b) => b.requests - a.requests);
}

/** Which keys each grouping shows, per subset: kinds all, operators and
 *  bots the top few, the rest as one "Other" series. */
function pickSeries(rows: Row[]) {
  const keyTotals = new Map<string, number>();
  for (const row of rows) {
    const kind = crawlerKind(row.role, row.operator);
    for (const subset of SUBSETS) {
      if (!inSubset(subset, kind)) continue;
      for (const grouping of CRAWLER_GROUPINGS) {
        const id = `${subset}|${grouping}|${groupKey(grouping, row, kind)}`;
        keyTotals.set(id, (keyTotals.get(id) ?? 0) + row.requests);
      }
    }
  }
  const series = {} as Record<
    Subset,
    Record<CrawlerGrouping, { key: string; label: string }[]>
  >;
  const shown = new Set<string>();
  for (const subset of SUBSETS) {
    series[subset] = {} as Record<
      CrawlerGrouping,
      { key: string; label: string }[]
    >;
    for (const grouping of CRAWLER_GROUPINGS) {
      const prefix = `${subset}|${grouping}|`;
      const ranked = sort(
        [...keyTotals]
          .filter(([id, total]) => id.startsWith(prefix) && total > 0)
          .map(([id, total]) => ({ key: id.slice(prefix.length), total })),
        (a, b) => b.total - a.total,
      );
      const named = ranked.filter((entry) => entry.key !== OTHER_SERIES);
      // Kinds are few and fixed; operators and bots past the top share.
      const limit = grouping === "kind" ? named.length : TOP;
      const top = named.slice(0, limit);
      for (const entry of top) shown.add(`${prefix}${entry.key}`);
      series[subset][grouping] = [
        ...top.map((entry) => ({
          key: entry.key,
          label: groupLabel(grouping, entry.key),
        })),
        ...(ranked.length > top.length
          ? [{ key: OTHER_SERIES, label: "Other" }]
          : []),
      ];
    }
  }

  return { series, shown };
}

/** AI crawls per operator next to the visits its assistant sent. */
function aiOperators(current: Row[], visits: Map<string, number>) {
  const aiCrawls = new Map<string, number>();
  for (const row of current) {
    const kind = crawlerKind(row.role, row.operator);
    if (!isAiRead(kind)) continue;
    aiCrawls.set(
      row.operator,
      (aiCrawls.get(row.operator) ?? 0) + row.requests,
    );
  }
  const operators = [...new Set([...aiCrawls.keys(), ...visits.keys()])]
    .filter((id) => id !== "")
    .map((id) => ({
      operator: id,
      label: operatorLabel(id),
      crawls: aiCrawls.get(id) ?? 0,
      visits: visits.get(id) ?? 0,
    }));

  return sort(operators, (a, b) => b.crawls - a.crawls || b.visits - a.visits);
}
