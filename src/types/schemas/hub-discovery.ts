import { z } from "zod";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): the
// Discovery screen's requests, its URL, and the page filters the screen and
// the MCP tool share.

export const DISCOVERY_RANGES = [7, 28, 90] as const;
export type DiscoveryRange = (typeof DISCOVERY_RANGES)[number];

const rangeSchema = z.union([z.literal(7), z.literal(28), z.literal(90)]);
const pathSchema = z.string().min(1).max(2_000);
const daySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const DISCOVERY_FILTERS = [
  "all",
  "ai_no_visits",
  "visited_not_indexed",
  "bing_not_google",
  "bot_errors",
  "converts",
] as const;
export type DiscoveryFilter = (typeof DISCOVERY_FILTERS)[number];

export const DISCOVERY_FILTER_LABELS: Record<DiscoveryFilter, string> = {
  all: "All pages",
  ai_no_visits: "Read by AI bots, no AI visits",
  visited_not_indexed: "Visited, not indexed by Google",
  bing_not_google: "Indexed by Bing, not Google",
  bot_errors: "Crawlers got errors",
  converts: "Brought signups",
};

/** The screen's summary tiles also filter the table by coverage: pages
 *  Google indexed, shown in search, visited. Screen only; the MCP tool
 *  keeps the problem filters above. */
export const DISCOVERY_COVERAGE = [
  "indexed",
  "impressions",
  "visited",
] as const;
export type DiscoveryCoverage = (typeof DISCOVERY_COVERAGE)[number];
export type DiscoveryViewFilter = DiscoveryFilter | DiscoveryCoverage;

/** AI-bot reads that count as "read by AI bots": every few days, not one
 *  weekly sitemap sweep. The filter and the inbox insight share it. */
export const AI_READ_MIN_CRAWLS = 10;

type FilterablePage = {
  google: string;
  notMeantToRank: string | null;
  bing: string;
  crawl: { ai: number; errors: number };
  visits: { total: number; ai: number };
  cta: { signupsFirst: number; signupsLast: number };
};

export function matchesFilter(
  page: FilterablePage,
  filter: DiscoveryFilter,
): boolean {
  switch (filter) {
    case "all":
      return true;
    case "ai_no_visits":
      return (
        page.crawl.ai >= AI_READ_MIN_CRAWLS &&
        page.visits.ai === 0 &&
        page.notMeantToRank === null
      );
    case "visited_not_indexed":
      return (
        page.visits.total > 0 &&
        page.google === "not_indexed" &&
        page.notMeantToRank === null
      );
    case "bing_not_google":
      return page.bing === "indexed" && page.google === "not_indexed";
    case "bot_errors":
      return page.crawl.errors > 0;
    case "converts":
      return page.cta.signupsFirst + page.cta.signupsLast > 0;
  }
}

export const discoveryPagesSchema = z.object({
  projectId: z.string().min(1),
  days: rangeSchema,
});

export const discoveryPageSchema = z.object({
  projectId: z.string().min(1),
  days: rangeSchema,
  path: pathSchema,
  /** The annotated day to read the change for; the newest readable one
   *  when absent. */
  change: daySchema.optional(),
});

export const discoveryProjectSchema = z.object({
  projectId: z.string().min(1),
});

export const INSIGHT_ACTIONS = ["done", "dismiss", "snooze", "reopen"] as const;

export const insightActionSchema = z.object({
  projectId: z.string().min(1),
  id: z.string().min(1).max(64),
  action: z.enum(INSIGHT_ACTIONS),
  /** Why it was dismissed. */
  reason: z.string().trim().max(300).optional(),
});

export const insightSeenSchema = z.object({
  projectId: z.string().min(1),
  ids: z.array(z.string().min(1).max(64)).max(90),
});

/** The Discovery screen's URL: range, filter, search, and the open page
 *  with the change it reads. */
export const discoverySearchSchema = z.object({
  days: rangeSchema.optional().catch(undefined),
  filter: z
    .enum([...DISCOVERY_FILTERS, ...DISCOVERY_COVERAGE])
    .optional()
    .catch(undefined),
  q: z.string().max(200).optional().catch(undefined),
  page: pathSchema.optional().catch(undefined),
  change: daySchema.optional().catch(undefined),
});
