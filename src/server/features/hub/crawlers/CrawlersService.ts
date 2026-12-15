import { sort } from "remeda";
import {
  MONITORING_OPERATOR,
  operatorLabel,
  PROBABLY_AI_OPERATOR,
  type BotRole,
} from "@/shared/trafficSources";
import {
  type CrawlerKind,
  type CrawlerRange,
} from "@/types/schemas/hub-crawlers";
import { utcDay, utcDaysBefore } from "../hubDb";
import { HubRepository } from "../repositories/HubRepository";
import { type HttpStatusClass } from "./crawlerClassify";
import { CrawlersRepository } from "./CrawlersRepository";
import { crawlerStateSchema } from "./CrawlerSyncService";

// Seenly growth hub, Crawlers (fork feature, see FORK-CHANGES.md): what the
// Crawlers screen shows, for the last 7 or 28 UTC days up to today, and
// how far back the stored days reach. Uptime monitors are no crawlers: as
// on Discovery, they are left out of every total, the chart, the bots and
// the paths, and only counted in a note of their own.

const MAX_PAGES = 1000;

export type StatusCounts = Record<HttpStatusClass, number>;

function emptyStatus(): StatusCounts {
  return { "1xx": 0, "2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0 };
}

function emptyKinds(): Record<CrawlerKind, number> {
  return {
    search_engine: 0,
    ai_search: 0,
    user_fetch: 0,
    training: 0,
    probably_ai: 0,
    other: 0,
  };
}

/** A bot's group on the screens: its role, with undeclared bots split into
 *  the ones that look like AI and the rest. */
export function crawlerKind(role: BotRole, operator: string): CrawlerKind {
  if (role !== "undeclared") return role;
  return operator === PROBABLY_AI_OPERATOR ? "probably_ai" : "other";
}

function rangeOf(days: CrawlerRange, now: Date) {
  return { from: utcDaysBefore(now, days - 1), to: utcDay(now), days };
}

export type CrawlerBot = {
  bot: string;
  operator: string;
  operatorLabel: string;
  kind: CrawlerKind;
  requests: number;
  /** Requests Cloudflare verified as this bot's. */
  verified: number;
  pages: number;
  status: StatusCounts;
};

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

async function getOverview(
  projectId: string,
  days: CrawlerRange,
  now = new Date(),
) {
  const range = rangeOf(days, now);
  const [statusRows, pageCounts, dailyRows, coverage] = await Promise.all([
    CrawlersRepository.botStatusTotals(projectId, range.from, range.to),
    CrawlersRepository.botPageCounts(projectId, range.from, range.to),
    CrawlersRepository.dailyTotals(projectId, range.from, range.to),
    getCoverage(projectId),
  ]);

  const bots = new Map<string, CrawlerBot>();
  const status = emptyStatus();
  const monitors = { requests: 0, names: new Set<string>() };
  for (const row of statusRows) {
    if (row.operator === MONITORING_OPERATOR) {
      monitors.requests += row.requests;
      monitors.names.add(row.bot);
      continue;
    }
    const bot = bots.get(row.bot) ?? {
      bot: row.bot,
      operator: row.operator,
      operatorLabel: operatorLabel(row.operator),
      kind: crawlerKind(row.role, row.operator),
      requests: 0,
      verified: 0,
      pages: pageCounts.get(row.bot) ?? 0,
      status: emptyStatus(),
    };
    bot.requests += row.requests;
    bot.verified += row.verified;
    bot.status[row.statusClass] += row.requests;
    status[row.statusClass] += row.requests;
    bots.set(row.bot, bot);
  }

  const byDay = new Map<string, Record<CrawlerKind, number>>();
  for (let back = days - 1; back >= 0; back -= 1) {
    byDay.set(utcDaysBefore(now, back), emptyKinds());
  }
  for (const row of dailyRows) {
    const values = byDay.get(row.date);
    if (values && row.operator !== MONITORING_OPERATOR) {
      values[crawlerKind(row.role, row.operator)] += row.requests;
    }
  }

  const list = sort([...bots.values()], (a, b) => b.requests - a.requests);
  return {
    range,
    coverage,
    hasData: statusRows.length > 0,
    requests: list.reduce((total, bot) => total + bot.requests, 0),
    /** Uptime monitors' requests, left out of everything else. */
    monitors: {
      requests: monitors.requests,
      names: sort([...monitors.names], (a, b) => a.localeCompare(b)),
    },
    status,
    bots: list,
    daily: [...byDay].map(([date, values]) => ({ date, values })),
  };
}

export type CrawlerPage = {
  path: string;
  requests: number;
  status: StatusCounts;
  /** Bots that read it, busiest first. */
  bots: { bot: string; requests: number; bad: number }[];
};

async function getPages(
  projectId: string,
  days: CrawlerRange,
  bot: string | null,
  now = new Date(),
) {
  const range = rangeOf(days, now);
  const rows = await CrawlersRepository.pageTotals(
    projectId,
    range.from,
    range.to,
    bot,
  );
  const pages = new Map<string, CrawlerPage>();
  for (const row of rows) {
    if (row.operator === MONITORING_OPERATOR) continue;
    const page = pages.get(row.path) ?? {
      path: row.path,
      requests: 0,
      status: emptyStatus(),
      bots: [],
    };
    page.requests += row.requests;
    page.status[row.statusClass] += row.requests;
    const bad =
      row.statusClass === "4xx" || row.statusClass === "5xx" ? row.requests : 0;
    const reader = page.bots.find((entry) => entry.bot === row.bot);
    if (reader) {
      reader.requests += row.requests;
      reader.bad += bad;
    } else {
      page.bots.push({ bot: row.bot, requests: row.requests, bad });
    }
    pages.set(row.path, page);
  }
  const list = sort(
    [...pages.values()].map((page) => ({
      ...page,
      bots: sort(page.bots, (a, b) => b.requests - a.requests),
    })),
    (a, b) => b.requests - a.requests || a.path.localeCompare(b.path),
  );
  return {
    range,
    total: list.length,
    pages: list.slice(0, MAX_PAGES),
  };
}

export const CrawlersService = { getOverview, getPages } as const;
