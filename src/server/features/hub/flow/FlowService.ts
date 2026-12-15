import { BingRepository } from "@/server/features/bing/repositories/BingRepository";
import { AnalyticsSourceRepository } from "@/server/features/posthog/repositories/AnalyticsSourceRepository";
import { normalizePath } from "@/shared/hubPath";
import type { FlowRange } from "@/types/schemas/hub-flow";
import { CrawlersRepository } from "../crawlers/CrawlersRepository";
import { addDays, utcDay } from "../hubDb";
import { IndexService } from "../index/IndexService";
import { HubRepository } from "../repositories/HubRepository";
import { RevenueRepository } from "../revenue/RevenueRepository";
import { readKeyEventCounts } from "../traffic/keyEventCounts";
import { TrafficRepository } from "../traffic/TrafficRepository";
import { zonedDay } from "../traffic/zonedDays";
import { asSetupResult, HubSetupError, type HubProject } from "../types";
import {
  clickBasis,
  type ClickBasis,
  type FlowIndex,
  withPartialNotes,
  type FlowInput,
  type FlowPartial,
} from "./flowModel";
import {
  loadPeriod,
  loadSearchSeries,
  newestDay,
  windowOf,
  type FlowPeriodContext,
  type Range,
} from "./flowPeriod";
import { clicked, paying, signedUp, store, visited } from "./flowPeopleSteps";
import { found, indexed, shown } from "./flowSearchSteps";
import { topPages } from "./flowPages";
import { loadSourceStates } from "./flowSources";

// Seenly growth hub, Flow (fork feature, see FORK-CHANGES.md): the whole
// path from being found to paying for a project, or one page, over 7, 28
// or 90 days against the same span before. Built on the area repositories
// and services; the steps (and their shares and empty reasons) are worked
// out in flowSearchSteps.ts and flowPeopleSteps.ts.

type IndexPage = Awaited<
  ReturnType<typeof IndexService.getOverview>
>["pages"][number];

function indexOf(
  pages: IndexPage[],
  path: string | null,
  shownPaths: ReadonlySet<string>,
): FlowIndex {
  const chosen = path
    ? pages.filter((page) => page.path === path)
    : pages.filter((page) => page.inSitemap);
  const count = (test: (page: IndexPage) => boolean) =>
    chosen.filter(test).length;
  const one = path ? chosen[0] : undefined;
  return {
    sitemapPages: count((page) => page.inSitemap),
    googleIndexed: count((page) => page.google === "indexed"),
    bingIndexed: count((page) => page.bing === "indexed"),
    notInspected: count(
      (page) => page.google === "unknown" && page.notMeantToRank === null,
    ),
    indexedShown: count(
      (page) => page.google === "indexed" && shownPaths.has(page.path),
    ),
    googleReason:
      one?.reason?.label ??
      (one?.notMeantToRank
        ? `not meant to rank (${one.notMeantToRank})`
        : null),
  };
}

/** The PostHog key events standing in for clicks, or why they could not
 *  be read (the basis then has no clicks). */
async function fallbackClicks(input: {
  project: HubProject;
  basis: ClickBasis;
  days: number;
  timeZone: string;
  now: Date;
}): Promise<{ basis: ClickBasis; keyEvents: FlowPeriodContext["keyEvents"] }> {
  const { basis } = input;
  if (basis.kind !== "key_events") return { basis, keyEvents: null };
  const end = zonedDay(input.now, input.timeZone);
  const read = await asSetupResult(() =>
    readKeyEventCounts({
      projectId: input.project.id,
      domain: input.project.domain,
      events: basis.events,
      start: windowOf(end, input.days, 1).start,
      middle: windowOf(end, input.days, 0).start,
      end: addDays(end, 1),
    }),
  ).catch(() => {
    console.warn("hub.flow.key_events_failed");
    return { ok: false as const, message: "PostHog did not answer." };
  });
  if (read.ok) return { basis, keyEvents: read.value };
  return {
    basis: {
      kind: "none",
      empty: {
        reason: `No event carries click_id yet, and the PostHog key events could not be read: ${read.message}`,
        fix: "Send click_id on site clicks",
        href: "#google-analytics",
      },
    },
    keyEvents: null,
  };
}

/** The sources whose data starts inside the previous range. */
function partialOf(
  previous: Partial<Record<keyof FlowPartial, Range | null>>,
  first: Record<keyof FlowPartial, string | null>,
): FlowPartial {
  const out: FlowPartial = {};
  for (const key of ["crawls", "google", "bing", "visits"] as const) {
    const day = first[key];
    const range = previous[key];
    if (day && range && range.start < day) out[key] = day;
  }
  return out;
}

async function getFlow(input: {
  projectId: string;
  days: FlowRange;
  path?: string;
}) {
  const project = await HubRepository.getProject(input.projectId);
  if (!project) throw new HubSetupError("Project not found.");
  const path = input.path ? normalizePath(input.path) : null;
  if (input.path && !path) throw new HubSetupError("That is not a page path.");
  const { days } = input;
  const now = new Date();

  const [series, analytics, index, ever, revenueRows, first] =
    await Promise.all([
      loadSearchSeries(project.id, now, days),
      AnalyticsSourceRepository.get(project.id),
      IndexService.getOverview(project.id, now),
      TrafficRepository.countsEver(project.id),
      RevenueRepository.listSince(
        project.id,
        windowOf(utcDay(now), days, 1).start,
      ),
      Promise.all([
        CrawlersRepository.firstDate(project.id),
        TrafficRepository.firstDate(project.id),
        BingRepository.getFirstDataDay(project.id),
      ]),
    ]);
  const states = await loadSourceStates(project, {
    google: newestDay(series.google),
    bing: newestDay(series.bing),
  });
  const timeZone = analytics?.posthogTimeZone ?? "UTC";
  const clicks = await fallbackClicks({
    project,
    basis: clickBasis({
      posthog: states.sources.posthog,
      clicksEver: ever.clicks,
      keyEvents: analytics?.keyEvents ?? [],
    }),
    days,
    timeZone,
    now,
  });

  const context: FlowPeriodContext = {
    project,
    days,
    path,
    now,
    timeZone,
    sitemapPaths: new Set(
      index.pages.filter((page) => page.inSitemap).map((page) => page.path),
    ),
    series,
    revenueRows,
    keyEvents: clicks.keyEvents,
  };
  const [current, previous] = await Promise.all([
    loadPeriod(context, 0),
    loadPeriod(context, 1),
  ]);
  const flow: FlowInput = {
    scope: path ? "page" : "site",
    sources: states.sources,
    current,
    previous,
    index: indexOf(index.pages, path, current.pagesShown),
    clicks: clicks.basis,
    signupsEver: ever.signups,
    paddleTestData: states.paddleTestData,
  };
  return {
    projectId: project.id,
    path,
    days,
    generatedAt: now.toISOString(),
    /** Each source's own days: UTC for crawls, stores and revenue, the
     *  analytics zone for visits, clicks and signups, each search engine's
     *  up to its newest day. */
    ranges: {
      timeZone,
      current: current.ranges,
      previous: previous.ranges,
    },
    steps: withPartialNotes(
      [
        found(flow),
        indexed(flow),
        shown(flow),
        visited(flow),
        clicked(flow),
        signedUp(flow),
        store(flow),
        paying(flow),
      ],
      partialOf(previous.ranges, {
        crawls: first[0],
        visits: first[1],
        bing: first[2],
        // Search Console's stored days, oldest first.
        google: series.google[0]?.date ?? null,
      }),
    ),
    /** The site's top pages by visits, each with its own flow; none for
     *  one page's flow. */
    pages: current.pages ? topPages(current.pages, index.pages) : [],
  };
}

export const FlowService = { getFlow } as const;
