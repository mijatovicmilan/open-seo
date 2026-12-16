import {
  and,
  countDistinct,
  eq,
  gte,
  inArray,
  lte,
  min,
  ne,
  sql,
  sum,
} from "drizzle-orm";
import { db } from "@/db";
import { runBatch } from "@/db/runBatch";
import { hubCrawlerDaily, hubTrafficDaily } from "@/db/schema";
import { MONITORING_OPERATOR } from "@/shared/trafficSources";
import { AI_CHANNEL } from "@/types/schemas/hub-traffic";
import { chunkForInsert } from "../hubDb";

// Seenly growth hub, Crawlers (fork feature, see FORK-CHANGES.md): daily
// crawler aggregates in hub_crawler_daily. Every query is scoped by
// project_id; callers authorize it. Postgres returns sums as strings, so
// every aggregate goes through Number().

export type CrawlerDailyRow = typeof hubCrawlerDaily.$inferInsert;

const COLUMNS = 9;

/** Replaces the given days' rows with `rows`, in one batch. */
async function replaceDays(
  projectId: string,
  days: readonly string[],
  rows: readonly CrawlerDailyRow[],
): Promise<void> {
  if (days.length === 0) return;
  await runBatch((tx) => [
    tx
      .delete(hubCrawlerDaily)
      .where(
        and(
          eq(hubCrawlerDaily.projectId, projectId),
          inArray(hubCrawlerDaily.date, [...days]),
        ),
      ),
    ...chunkForInsert(rows, COLUMNS).map((chunk) =>
      tx.insert(hubCrawlerDaily).values(chunk),
    ),
  ]);
}

function inRange(projectId: string, from: string, to: string) {
  return and(
    eq(hubCrawlerDaily.projectId, projectId),
    gte(hubCrawlerDaily.date, from),
    lte(hubCrawlerDaily.date, to),
  );
}

const requests = sum(hubCrawlerDaily.requests);
const verifiedRequests = sql<
  string | number | null
>`sum(case when ${hubCrawlerDaily.verified} then ${hubCrawlerDaily.requests} else 0 end)`;

/** Requests per bot and status class, with the verified part. */
async function botStatusTotals(projectId: string, from: string, to: string) {
  const rows = await db
    .select({
      bot: hubCrawlerDaily.bot,
      operator: hubCrawlerDaily.operator,
      role: hubCrawlerDaily.botRole,
      statusClass: hubCrawlerDaily.statusClass,
      requests,
      verified: verifiedRequests,
    })
    .from(hubCrawlerDaily)
    .where(inRange(projectId, from, to))
    .groupBy(
      hubCrawlerDaily.bot,
      hubCrawlerDaily.operator,
      hubCrawlerDaily.botRole,
      hubCrawlerDaily.statusClass,
    );
  return rows.map((row) => ({
    ...row,
    requests: Number(row.requests ?? 0),
    verified: Number(row.verified ?? 0),
  }));
}

/** How many distinct pages each bot read. */
async function botPageCounts(projectId: string, from: string, to: string) {
  const rows = await db
    .select({
      bot: hubCrawlerDaily.bot,
      pages: countDistinct(hubCrawlerDaily.path),
    })
    .from(hubCrawlerDaily)
    .where(inRange(projectId, from, to))
    .groupBy(hubCrawlerDaily.bot);
  return new Map(rows.map((row) => [row.bot, Number(row.pages)]));
}

/** Requests per day, role and operator. */
async function dailyTotals(projectId: string, from: string, to: string) {
  const rows = await db
    .select({
      date: hubCrawlerDaily.date,
      role: hubCrawlerDaily.botRole,
      operator: hubCrawlerDaily.operator,
      requests,
    })
    .from(hubCrawlerDaily)
    .where(inRange(projectId, from, to))
    .groupBy(
      hubCrawlerDaily.date,
      hubCrawlerDaily.botRole,
      hubCrawlerDaily.operator,
    );
  return rows.map((row) => ({ ...row, requests: Number(row.requests ?? 0) }));
}

/** Requests per page, bot and status class; one bot's when `bot` is set. */
async function pageTotals(
  projectId: string,
  from: string,
  to: string,
  bot: string | null,
) {
  const rows = await db
    .select({
      path: hubCrawlerDaily.path,
      bot: hubCrawlerDaily.bot,
      operator: hubCrawlerDaily.operator,
      statusClass: hubCrawlerDaily.statusClass,
      requests,
    })
    .from(hubCrawlerDaily)
    .where(
      and(
        inRange(projectId, from, to),
        bot ? eq(hubCrawlerDaily.bot, bot) : undefined,
      ),
    )
    .groupBy(
      hubCrawlerDaily.path,
      hubCrawlerDaily.bot,
      hubCrawlerDaily.operator,
      hubCrawlerDaily.statusClass,
    );
  return rows.map((row) => ({ ...row, requests: Number(row.requests ?? 0) }));
}

/** Requests per day, bot and status class, with whether Cloudflare
 *  verified them: everything the Crawlers screen's numbers and charts are
 *  made of. */
async function dailyRows(projectId: string, from: string, to: string) {
  const rows = await db
    .select({
      date: hubCrawlerDaily.date,
      bot: hubCrawlerDaily.bot,
      operator: hubCrawlerDaily.operator,
      role: hubCrawlerDaily.botRole,
      statusClass: hubCrawlerDaily.statusClass,
      verified: hubCrawlerDaily.verified,
      requests,
    })
    .from(hubCrawlerDaily)
    .where(inRange(projectId, from, to))
    .groupBy(
      hubCrawlerDaily.date,
      hubCrawlerDaily.bot,
      hubCrawlerDaily.operator,
      hubCrawlerDaily.botRole,
      hubCrawlerDaily.statusClass,
      hubCrawlerDaily.verified,
    );
  return rows.map((row) => ({
    ...row,
    verified: Boolean(row.verified),
    requests: Number(row.requests ?? 0),
  }));
}

/** Each path crawled on each day (uptime monitors left out); one bot's
 *  when `bot` is set. */
async function pathDays(
  projectId: string,
  from: string,
  to: string,
  bot: string | null,
) {
  return db
    .selectDistinct({ date: hubCrawlerDaily.date, path: hubCrawlerDaily.path })
    .from(hubCrawlerDaily)
    .where(
      and(
        inRange(projectId, from, to),
        ne(hubCrawlerDaily.operator, MONITORING_OPERATOR),
        bot ? eq(hubCrawlerDaily.bot, bot) : undefined,
      ),
    );
}

/** Visits AI assistants sent, per operator id (PostHog's days, read from
 *  hub_traffic_daily, so the crawl and visit numbers can be set side by
 *  side). */
async function aiVisitsByOperator(projectId: string, from: string, to: string) {
  const t = hubTrafficDaily;
  const rows = await db
    .select({ operator: t.source, visits: sum(t.sessions) })
    .from(t)
    .where(
      and(
        eq(t.projectId, projectId),
        eq(t.channel, AI_CHANNEL),
        gte(t.date, from),
        lte(t.date, to),
      ),
    )
    .groupBy(t.source);
  return new Map(rows.map((row) => [row.operator, Number(row.visits ?? 0)]));
}

/** The first day with crawler rows; null before the first sync. */
async function firstDate(projectId: string): Promise<string | null> {
  const [row] = await db
    .select({ first: min(hubCrawlerDaily.date) })
    .from(hubCrawlerDaily)
    .where(eq(hubCrawlerDaily.projectId, projectId));
  return row?.first ?? null;
}

export const CrawlersRepository = {
  replaceDays,
  firstDate,
  botStatusTotals,
  botPageCounts,
  dailyTotals,
  pageTotals,
  dailyRows,
  pathDays,
  aiVisitsByOperator,
} as const;
