import { and, asc, eq, gte, lt, lte, ne, or, sql, sum } from "drizzle-orm";
import { db } from "@/db";
import {
  gscDailyPages,
  hubCrawlerDaily,
  hubCtaClicks,
  hubGscAiDailyPages,
  hubTrafficDaily,
  hubUrlInspections,
} from "@/db/schema";
import { MONITORING_OPERATOR } from "@/shared/trafficSources";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): the day
// series the page drawer, the change read and the inbox need. The area
// services answer per range; these answer per page and day, which no area
// screen asks for. Every query is scoped by project_id; callers authorize
// it. Postgres returns sums as strings, so every aggregate goes through
// Number().

const num = (value: unknown) => Number(value ?? 0);

/** Crawler requests per day, bot and status class for one page (UTC days). */
async function crawlerDays(
  projectId: string,
  path: string,
  from: string,
  to: string,
) {
  const t = hubCrawlerDaily;
  const rows = await db
    .select({
      date: t.date,
      bot: t.bot,
      operator: t.operator,
      role: t.botRole,
      statusClass: t.statusClass,
      requests: sum(t.requests),
    })
    .from(t)
    .where(
      and(
        eq(t.projectId, projectId),
        eq(t.path, path),
        gte(t.date, from),
        lte(t.date, to),
      ),
    )
    .groupBy(t.date, t.bot, t.operator, t.botRole, t.statusClass);
  return rows.map((row) => ({ ...row, requests: num(row.requests) }));
}

/** Every URL Inspection result kept for one page, oldest first. */
async function inspections(projectId: string, path: string) {
  return db
    .select({
      inspectedAt: hubUrlInspections.inspectedAt,
      verdict: hubUrlInspections.verdict,
      coverageState: hubUrlInspections.coverageState,
      indexingState: hubUrlInspections.indexingState,
      pageFetchState: hubUrlInspections.pageFetchState,
      robotsTxtState: hubUrlInspections.robotsTxtState,
      crawledAs: hubUrlInspections.crawledAs,
      lastCrawlTime: hubUrlInspections.lastCrawlTime,
      googleCanonical: hubUrlInspections.googleCanonical,
      userCanonical: hubUrlInspections.userCanonical,
      inspectionLink: hubUrlInspections.inspectionLink,
    })
    .from(hubUrlInspections)
    .where(
      and(
        eq(hubUrlInspections.projectId, projectId),
        eq(hubUrlInspections.path, path),
      ),
    )
    .orderBy(asc(hubUrlInspections.inspectedAt));
}

/** Google AI search impressions and clicks per day for one page. */
async function aiDays(
  projectId: string,
  path: string,
  from: string,
  to: string,
) {
  const t = hubGscAiDailyPages;
  const rows = await db
    .select({
      date: t.date,
      impressions: sum(t.impressions),
      clicks: sum(t.clicks),
    })
    .from(t)
    .where(
      and(
        eq(t.projectId, projectId),
        eq(t.path, path),
        gte(t.date, from),
        lte(t.date, to),
      ),
    )
    .groupBy(t.date);
  return rows.map((row) => ({
    date: row.date,
    impressions: num(row.impressions),
    clicks: num(row.clicks),
  }));
}

/** Sessions per day, landing page, channel and source; one page's when
 *  `path` is set. Days in the PostHog project's zone. */
async function trafficDays(
  projectId: string,
  from: string,
  to: string,
  path: string | null,
) {
  const t = hubTrafficDaily;
  const rows = await db
    .select({
      date: t.date,
      path: t.path,
      channel: t.channel,
      source: t.source,
      sessions: sum(t.sessions),
    })
    .from(t)
    .where(
      and(
        eq(t.projectId, projectId),
        gte(t.date, from),
        lte(t.date, to),
        path ? eq(t.path, path) : undefined,
      ),
    )
    .groupBy(t.date, t.path, t.channel, t.source);
  return rows.map((row) => ({ ...row, sessions: num(row.sessions) }));
}

/** Search Console clicks and impressions per page URL and day (Pacific
 *  days), every page; with `path`, at least that page's URLs. Callers
 *  still match each URL to its path (pathOnSite): the filter only keeps
 *  one page's drawer from reading every page. It looks for the path's last
 *  segment in any letter case, and is skipped for the root and for
 *  segments with percent escapes, which Search Console may send decoded. */
async function searchDays(
  projectId: string,
  from: string,
  to: string,
  path?: string,
) {
  const t = gscDailyPages;
  const segment = path?.split("/").at(-1) ?? "";
  return db
    .select({
      page: t.page,
      date: t.date,
      clicks: t.clicks,
      impressions: t.impressions,
    })
    .from(t)
    .where(
      and(
        eq(t.projectId, projectId),
        gte(t.date, from),
        lte(t.date, to),
        segment && !segment.includes("%")
          ? sql`lower(${t.page}) like ${`%${segment.toLowerCase()}%`}`
          : undefined,
      ),
    );
}

/** Clicks made on one page or in a session that landed on it, from `from`
 *  (inclusive) to `to` (exclusive). */
async function clicksOnPage(
  projectId: string,
  path: string,
  from: string,
  to: string,
) {
  return db
    .select({
      clickedAt: hubCtaClicks.clickedAt,
      path: hubCtaClicks.path,
      landingPath: hubCtaClicks.landingPath,
    })
    .from(hubCtaClicks)
    .where(
      and(
        eq(hubCtaClicks.projectId, projectId),
        gte(hubCtaClicks.clickedAt, from),
        lt(hubCtaClicks.clickedAt, to),
        or(eq(hubCtaClicks.path, path), eq(hubCtaClicks.landingPath, path)),
      ),
    );
}

/** The paths each stored source ever saw: crawled (uptime monitors left
 *  out), visited, shown in Google's AI features, and the URLs Search
 *  Console showed. */
async function seenPaths(projectId: string) {
  const [crawled, visited, aiShown, searchShown] = await Promise.all([
    db
      .selectDistinct({ path: hubCrawlerDaily.path })
      .from(hubCrawlerDaily)
      .where(
        and(
          eq(hubCrawlerDaily.projectId, projectId),
          ne(hubCrawlerDaily.operator, MONITORING_OPERATOR),
        ),
      ),
    db
      .selectDistinct({ path: hubTrafficDaily.path })
      .from(hubTrafficDaily)
      .where(eq(hubTrafficDaily.projectId, projectId)),
    db
      .selectDistinct({ path: hubGscAiDailyPages.path })
      .from(hubGscAiDailyPages)
      .where(eq(hubGscAiDailyPages.projectId, projectId)),
    db
      .selectDistinct({ page: gscDailyPages.page })
      .from(gscDailyPages)
      .where(eq(gscDailyPages.projectId, projectId)),
  ]);
  return {
    crawled: crawled.map((row) => row.path),
    visited: visited.map((row) => row.path),
    aiShown: aiShown.map((row) => row.path),
    searchUrls: searchShown.map((row) => row.page),
  };
}

export const DiscoveryRepository = {
  crawlerDays,
  inspections,
  aiDays,
  trafficDays,
  searchDays,
  clicksOnPage,
  seenPaths,
} as const;
