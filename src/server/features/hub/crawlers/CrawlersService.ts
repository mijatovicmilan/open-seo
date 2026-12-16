import { sort } from "remeda";
import { MONITORING_OPERATOR } from "@/shared/trafficSources";
import { type CrawlerRange } from "@/types/schemas/hub-crawlers";
import { utcDay, utcDaysBefore } from "../hubDb";
import { type HttpStatusClass } from "./crawlerClassify";
import { getCrawlerOverview } from "./crawlerOverview";
import { CrawlersRepository } from "./CrawlersRepository";

export { crawlerKind } from "./crawlerOverview";

// Seenly growth hub, Crawlers (fork feature, see FORK-CHANGES.md): what the
// Crawlers screen shows, for the last 7 or 28 UTC days up to today: the
// overview (crawlerOverview.ts) and the paths crawlers read. Uptime
// monitors are no crawlers: as on Discovery, they are left out.

const MAX_PAGES = 1000;

export type StatusCounts = Record<HttpStatusClass, number>;

function emptyStatus(): StatusCounts {
  return { "1xx": 0, "2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0 };
}

function rangeOf(days: CrawlerRange, now: Date) {
  return { from: utcDaysBefore(now, days - 1), to: utcDay(now), days };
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

export const CrawlersService = {
  getOverview: getCrawlerOverview,
  getPages,
} as const;
