import { normalizeHost } from "@/shared/hubPath";
import { MONITORING_OPERATOR } from "@/shared/trafficSources";
import { AI_CHANNEL } from "@/types/schemas/hub-traffic";
import { CrawlersRepository } from "../crawlers/CrawlersRepository";
import { utcDay, utcDaysBefore } from "../hubDb";
import { QualityRepository } from "../quality/QualityRepository";
import { SitePagesRepository } from "../repositories/SitePagesRepository";
import { TrafficRepository } from "../traffic/TrafficRepository";
import { addDays } from "../traffic/zonedDays";
import type { HubProject, HubRunResult } from "../types";
import { DiscoveryRepository } from "./DiscoveryRepository";
import {
  AI_KINDS,
  annotationSource,
  loadPages,
  pathOnSite,
} from "./discoveryPages";
import { planInsights } from "./insightLifecycle";
import { runInsightRules, SOURCE, type RulePage } from "./insightRules";
import { InsightsRepository } from "./InsightsRepository";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): the
// insights connector's run. It joins the last 28 days per page (plus the
// last 7 days of crawler errors, 90 days of AI visits, the search clicks
// per day and every source that ever saw a page), runs the rules, and
// writes the plan.

const RULE_DAYS = 28;
const AI_VISIT_DAYS = 90;
const ERROR_DAYS = 7;
const SEARCH_DAYS = 45;
const ANNOTATION_DAYS = 60;
const ANNOTATION_LIMIT = 500;
const DAY_MS = 86_400_000;

export async function runInsights(
  project: HubProject,
  now: Date,
): Promise<HubRunResult> {
  const site = normalizeHost(project.domain);
  const joined = await loadPages(project, RULE_DAYS, now);
  const { sources, searchThrough } = joined;
  const zone = joined.range.visits;
  const [listed, errorRows, aiVisitRows, seen, searchRows, notes, stored] =
    await Promise.all([
      SitePagesRepository.listInSitemap(project.id),
      CrawlersRepository.pageTotals(
        project.id,
        utcDaysBefore(now, ERROR_DAYS - 1),
        utcDay(now),
        null,
      ),
      TrafficRepository.pagesByChannel(
        project.id,
        addDays(zone.end, -(AI_VISIT_DAYS - 1)),
        zone.end,
      ),
      DiscoveryRepository.seenPaths(project.id),
      searchThrough
        ? DiscoveryRepository.searchDays(
            project.id,
            addDays(searchThrough, -SEARCH_DAYS),
            searchThrough,
          )
        : Promise.resolve([]),
      QualityRepository.listAnnotations(
        project.id,
        utcDaysBefore(now, ANNOTATION_DAYS),
        ANNOTATION_LIMIT,
        "web",
      ),
      InsightsRepository.list(project.id),
    ]);

  const listedSince = new Map(
    listed.map((page) => [page.path, page.firstSeenAt]),
  );
  const errors = new Map<
    string,
    { crawls: number; "4xx": number; "5xx": number; bots: Set<string> }
  >();
  for (const row of errorRows) {
    if (row.operator === MONITORING_OPERATOR) continue;
    const entry = errors.get(row.path) ?? {
      crawls: 0,
      "4xx": 0,
      "5xx": 0,
      bots: new Set<string>(),
    };
    entry.crawls += row.requests;
    if (row.statusClass === "4xx" || row.statusClass === "5xx") {
      entry[row.statusClass] += row.requests;
      entry.bots.add(row.bot);
    }
    errors.set(row.path, entry);
  }
  const aiVisits = new Map<string, number>();
  for (const row of aiVisitRows) {
    if (row.channel !== AI_CHANNEL) continue;
    aiVisits.set(row.path, (aiVisits.get(row.path) ?? 0) + row.sessions);
  }
  const crawled = new Set(seen.crawled);
  const visited = new Set(seen.visited);
  const shown = new Set([
    ...seen.aiShown,
    ...seen.searchUrls.flatMap((url) => pathOnSite(url, site) ?? []),
  ]);
  const searchClicks = new Map<string, Map<string, number>>();
  for (const row of searchRows) {
    const path = pathOnSite(row.page, site);
    if (!path) continue;
    const series = searchClicks.get(path) ?? new Map<string, number>();
    series.set(row.date, (series.get(row.date) ?? 0) + row.clicks);
    searchClicks.set(path, series);
  }

  const pages: RulePage[] = joined.pages.map((page) => {
    const errorsOn = errors.get(page.path);
    const seenBy = (
      [
        [crawled.has(page.path), SOURCE.cloudflare],
        [shown.has(page.path), SOURCE.search],
        [visited.has(page.path), SOURCE.traffic],
        [page.google === "indexed", SOURCE.inspection],
        [page.bing !== "unknown", SOURCE.bing],
      ] as const
    )
      .filter(([saw]) => saw)
      .map(([, source]): string => source);
    return {
      path: page.path,
      inSitemap: page.inSitemap,
      listedSince: listedSince.get(page.path) ?? null,
      google: page.google,
      notMeantToRank: page.notMeantToRank,
      reason: page.googleReason,
      bing: page.bing,
      aiCrawls: page.crawl.ai,
      aiBots: page.crawl.bots
        .filter((bot) => AI_KINDS.has(bot.kind))
        .slice(0, 3)
        .map((bot) => bot.bot),
      crawls7: errorsOn?.crawls ?? 0,
      errors7: { "4xx": errorsOn?.["4xx"] ?? 0, "5xx": errorsOn?.["5xx"] ?? 0 },
      errorBots: [...(errorsOn?.bots ?? [])].slice(0, 3),
      aiVisits90: aiVisits.get(page.path) ?? 0,
      sessions: page.visits.total,
      signups: Math.max(page.cta.signupsFirst, page.cta.signupsLast),
      seenBy,
    };
  });

  // Only the days with crawler data count: a new zone is backfilled over
  // a few runs.
  const crawls = joined.range.crawls;
  const dataFrom = joined.crawlersDataFrom;
  const crawlDays = dataFrom
    ? Math.round(
        (Date.parse(crawls.end) -
          Date.parse(dataFrom > crawls.start ? dataFrom : crawls.start)) /
          DAY_MS,
      ) + 1
    : 0;

  const candidates = runInsightRules({
    now,
    crawlDays,
    connected: {
      sitemap: sources.sitemap,
      cloudflare: sources.crawlers,
      inspection: sources.inspection,
      bing: sources.bing,
      search: sources.search,
      traffic: sources.traffic,
    },
    pages,
    searchClicks,
    searchThrough,
    annotations: notes.map((note) => ({
      date: note.date,
      path: note.path,
      title: note.title,
      source: annotationSource(note.source),
    })),
  });
  const plan = planInsights(candidates, stored, now);
  await InsightsRepository.applyPlan(project.id, plan, now.toISOString());

  const parts = [`${candidates.length} firing`, `${plan.insert.length} new`];
  if (plan.clear.length > 0) parts.push(`${plan.clear.length} cleared`);
  if (plan.held > 0) parts.push(`${plan.held} held for next week`);
  return {
    rowsWritten: plan.insert.length + plan.update.length + plan.clear.length,
    message: parts.join(", "),
  };
}
