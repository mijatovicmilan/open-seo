import { reverse, sort } from "remeda";
import { normalizeHost } from "@/shared/hubPath";
import { pageSection } from "@/shared/pageSection";
import { MONITORING_OPERATOR } from "@/shared/trafficSources";
import { crawlerKind } from "../crawlers/CrawlersService";
import { addDays, utcDay } from "../hubDb";
import { googleState } from "../index/pageStatus";
import { QualityRepository } from "../quality/QualityRepository";
import { attributeSignups } from "../traffic/attribution";
import { TrafficRepository } from "../traffic/TrafficRepository";
import { zonedDay, zonedDayStart } from "../traffic/zonedDays";
import type { HubProject } from "../types";
import {
  describeChange,
  readChange,
  type ChangeRead,
  type DaySeries,
} from "./changeRead";
import { DiscoveryRepository } from "./DiscoveryRepository";
import {
  aiReferrals,
  crawlKinds,
  searchSeries,
  searchUrls,
  topQueries,
} from "./discoveryPageDetail";
import {
  AI_KINDS,
  annotationSource,
  loadPages,
  pathOnSite,
  visitGroup,
  type VisitGroup,
} from "./discoveryPages";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): one
// page's drawer. A timeline per day of everything that touched the page
// (crawls, index changes, search and AI impressions, visits by channel,
// clicks and signups, and the annotations of its own or the whole site),
// and a change read for an annotated day against same-type pages.

const ANNOTATION_LIMIT = 500;
const CHANGE_LOOKBACK_DAYS = 90;
const MAX_CONTROLS = 200;
/** Pages with their own change this close to the date are no control. */
const CONTROL_QUIET_DAYS = 3;

export type TimelineEvent = {
  kind: string;
  title: string;
  source: string;
  severity: "info" | "good" | "warn" | "bad";
  url: string | null;
};

export type TimelineDay = {
  date: string;
  crawl: { ai: number; search: number; other: number; errors: number };
  search: { clicks: number; impressions: number };
  aiImpressions: number;
  visits: Record<VisitGroup, number>;
  ctaClicks: number;
  signups: number;
  events: TimelineEvent[];
};

const emptyDay = (date: string): TimelineDay => ({
  date,
  crawl: { ai: 0, search: 0, other: 0, errors: 0 },
  search: { clicks: 0, impressions: 0 },
  aiImpressions: 0,
  visits: { ai: 0, google: 0, bing: 0, direct: 0, other: 0 },
  ctaClicks: 0,
  signups: 0,
  events: [],
});

function addTo(
  map: Map<string, Map<string, number>>,
  path: string,
  date: string,
  value: number,
) {
  const series = map.get(path) ?? new Map<string, number>();
  series.set(date, (series.get(date) ?? 0) + value);
  map.set(path, series);
}

const later = (a: string, b: string) => (a > b ? a : b);

type SignupRow = Awaited<
  ReturnType<typeof TrafficRepository.signupsWithClicks>
>[number];

/** Signups credited to the page, on the day they happened. A signup counts
 *  once for the page, whichever credit names it. */
function addSignups(
  byDay: Map<string, TimelineDay>,
  signups: readonly SignupRow[],
  zone: string,
  path: string,
) {
  for (const signup of signups) {
    const day = byDay.get(zonedDay(new Date(signup.createdAt), zone));
    if (!day) continue;
    const credit = attributeSignups([signup], []).byPage;
    if (
      credit.first.some((entry) => entry.key === path) ||
      credit.last.some((entry) => entry.key === path)
    ) {
      day.signups += 1;
    }
  }
}

type InspectionRow = Awaited<
  ReturnType<typeof DiscoveryRepository.inspections>
>[number];

/** Each time Google's verdict or coverage state changed. */
function addIndexEvents(
  byDay: Map<string, TimelineDay>,
  inspections: readonly InspectionRow[],
) {
  let previous: string | null = null;
  for (const inspection of inspections) {
    const google = googleState(inspection);
    const state = `${google}|${inspection.coverageState ?? ""}`;
    if (state !== previous) {
      byDay.get(inspection.inspectedAt.slice(0, 10))?.events.push({
        kind: "index",
        title: `Google: ${inspection.coverageState ?? inspection.verdict}`,
        source: "URL Inspection",
        severity:
          google === "indexed" ? "good" : previous === null ? "info" : "bad",
        url: null,
      });
    }
    previous = state;
  }
}

export type PageChangeRead = {
  metric: string;
  source: string;
  read: ChangeRead;
  summary: string;
};

export async function loadPage(input: {
  project: HubProject;
  path: string;
  days: number;
  change: string | null;
  now: Date;
}) {
  const { project, path, days, now } = input;
  const site = normalizeHost(project.domain);
  const all = await loadPages(project, days, now);
  const pageRow = all.pages.find((page) => page.path === path) ?? null;
  const zone = all.range.visits.timeZone;
  const end = later(utcDay(now), all.range.visits.end);
  const start = addDays(end, -(days - 1));

  // The search chart compares its range with the one before it.
  const searchRange = all.range.search;
  const searchPrevious = searchRange
    ? addDays(searchRange.start, -days)
    : start;
  const searchFrom = searchPrevious < start ? searchPrevious : start;
  const fromInstant = zonedDayStart(start, zone);
  const toInstant = zonedDayStart(addDays(end, 1), zone);
  const [crawls, inspections, aiDays, visits, clicks, signups, notes, search] =
    await Promise.all([
      DiscoveryRepository.crawlerDays(project.id, path, start, end),
      DiscoveryRepository.inspections(project.id, path),
      DiscoveryRepository.aiDays(project.id, path, start, end),
      DiscoveryRepository.trafficDays(project.id, start, end, path),
      DiscoveryRepository.clicksOnPage(
        project.id,
        path,
        fromInstant,
        toInstant,
      ),
      TrafficRepository.signupsWithClicks(project.id, fromInstant, toInstant),
      QualityRepository.listAnnotations(
        project.id,
        addDays(end, -CHANGE_LOOKBACK_DAYS),
        ANNOTATION_LIMIT,
        "web",
      ),
      DiscoveryRepository.searchDays(project.id, searchFrom, end, path),
    ]);
  const queries = await topQueries(
    project.id,
    searchUrls(search, path, site),
    searchRange,
  );

  const byDay = new Map<string, TimelineDay>();
  for (let day = start; day <= end; day = addDays(day, 1)) {
    byDay.set(day, emptyDay(day));
  }
  const dayOf = (date: string) => byDay.get(date);

  for (const row of crawls) {
    const day = dayOf(row.date);
    if (!day || row.operator === MONITORING_OPERATOR) continue;
    const kind = crawlerKind(row.role, row.operator);
    if (AI_KINDS.has(kind)) day.crawl.ai += row.requests;
    else if (kind === "search_engine") day.crawl.search += row.requests;
    else day.crawl.other += row.requests;
    if (row.statusClass === "4xx" || row.statusClass === "5xx") {
      day.crawl.errors += row.requests;
    }
  }
  for (const row of search) {
    const day = pathOnSite(row.page, site) === path ? dayOf(row.date) : null;
    if (!day) continue;
    day.search.clicks += row.clicks;
    day.search.impressions += row.impressions;
  }
  for (const row of aiDays) {
    const day = dayOf(row.date);
    if (day) day.aiImpressions += row.impressions;
  }
  for (const row of visits) {
    const day = dayOf(row.date);
    if (day) day.visits[visitGroup(row.channel, row.source)] += row.sessions;
  }
  for (const click of clicks) {
    const day = dayOf(zonedDay(new Date(click.clickedAt), zone));
    if (day && click.path === path) day.ctaClicks += 1;
  }
  addSignups(byDay, signups, zone, path);
  addIndexEvents(byDay, inspections);
  const pageNotes = notes.filter(
    (note) => note.path === null || note.path === path,
  );
  for (const note of pageNotes) {
    dayOf(note.date)?.events.push({
      kind: note.kind,
      title: note.path ? note.title : `${note.title} (site-wide)`,
      source: annotationSource(note.source),
      severity: note.severity,
      url: note.url,
    });
  }

  // Change read: every annotated day that touches the page.
  const changeDates = sort(
    [...new Set(pageNotes.map((note) => note.date))],
    (a, b) => b.localeCompare(a),
  ).map((date) => ({
    date,
    titles: pageNotes
      .filter((note) => note.date === date)
      .map((note) => note.title),
  }));
  // Visits of today are still coming in; Search Console's final days end
  // a few days back.
  const visitsThrough = addDays(all.range.visits.end, -1);
  const latest = later(visitsThrough, all.searchThrough ?? "");
  const readable = (date: string) => date <= addDays(latest, -7);
  const chosen =
    input.change ??
    changeDates.find((entry) => readable(entry.date))?.date ??
    null;
  const reads = chosen
    ? await readChanges({
        project,
        path,
        date: chosen,
        pages: all.pages.map((page) => page.path),
        busy: notes
          .filter((note) => note.path !== null)
          .map((note) => ({ path: note.path ?? "", date: note.date })),
        site,
        searchThrough: all.sources.search ? all.searchThrough : null,
        visitsThrough: all.sources.traffic ? visitsThrough : null,
      })
    : [];

  const crawlRange = { start, end };
  return {
    path,
    row: pageRow,
    /** Google's latest URL Inspection answer for the page. */
    inspection: inspections.at(-1) ?? null,
    search: {
      through: all.sources.search ? all.searchThrough : null,
      days: searchSeries({
        rows: search,
        path,
        site,
        range: searchRange,
        days,
      }),
    },
    crawlKinds: crawlKinds(crawls, crawlRange),
    aiReferrals: aiReferrals(visits, crawlRange),
    queries,
    annotations: pageNotes.map((note) => ({
      date: note.date,
      label: note.path ? note.title : `${note.title} (site-wide)`,
    })),
    range: all.range,
    sources: all.sources,
    freshness: all.freshness,
    timeline: reverse([...byDay.values()]),
    changes: { dates: changeDates, chosen, reads },
  };
}

async function readChanges(input: {
  project: HubProject;
  path: string;
  date: string;
  pages: string[];
  busy: { path: string; date: string }[];
  site: string | null;
  searchThrough: string | null;
  visitsThrough: string | null;
}): Promise<PageChangeRead[]> {
  const { project, path, date } = input;
  const section = pageSection(path);
  const quietFrom = addDays(date, -CONTROL_QUIET_DAYS);
  const quietTo = addDays(date, CONTROL_QUIET_DAYS);
  const busy = new Set(
    input.busy
      .filter((note) => note.date >= quietFrom && note.date <= quietTo)
      .map((note) => note.path),
  );
  const controls = input.pages
    .filter(
      (other) =>
        other !== path && pageSection(other) === section && !busy.has(other),
    )
    .slice(0, MAX_CONTROLS);
  const from = addDays(date, -28);
  const to = addDays(date, 27);
  const [search, visits] = await Promise.all([
    input.searchThrough
      ? DiscoveryRepository.searchDays(project.id, from, to)
      : Promise.resolve([]),
    input.visitsThrough
      ? DiscoveryRepository.trafficDays(project.id, from, to, null)
      : Promise.resolve([]),
  ]);

  const reads: PageChangeRead[] = [];
  const read = (
    metric: string,
    source: string,
    series: Map<string, Map<string, number>>,
    lastDay: string,
  ) => {
    const empty: DaySeries = new Map();
    const result = readChange({
      date,
      lastDay,
      page: series.get(path) ?? empty,
      controls: controls.map((other) => series.get(other) ?? empty),
      metric,
    });
    reads.push({
      metric,
      source,
      read: result,
      summary: describeChange(result, metric),
    });
  };
  if (input.searchThrough) {
    const clicks = new Map<string, Map<string, number>>();
    for (const row of search) {
      const onSite = pathOnSite(row.page, input.site);
      if (onSite) addTo(clicks, onSite, row.date, row.clicks);
    }
    read("search clicks", "Search Console", clicks, input.searchThrough);
  }
  if (input.visitsThrough) {
    const sessions = new Map<string, Map<string, number>>();
    for (const row of visits) addTo(sessions, row.path, row.date, row.sessions);
    read("visits", "PostHog", sessions, input.visitsThrough);
  }
  return reads;
}
