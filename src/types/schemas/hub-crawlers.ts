import { z } from "zod";

// Seenly growth hub, Crawlers (fork feature, see FORK-CHANGES.md): the
// Crawlers screen's requests, and the groups it shows crawlers in.

/** Cloudflare keeps request analytics for 31 days on the Free plan, so the
 *  longest range is four whole weeks. */
export const CRAWLER_RANGES = [7, 28] as const;
export type CrawlerRange = (typeof CRAWLER_RANGES)[number];

/** A bot's role, with undeclared bots split into the ones that look like
 *  AI and the rest. */
export const CRAWLER_KINDS = [
  "search_engine",
  "ai_search",
  "user_fetch",
  "training",
  "probably_ai",
  "other",
] as const;
export type CrawlerKind = (typeof CRAWLER_KINDS)[number];

const rangeSchema = z.union([z.literal(7), z.literal(28)]);

export const crawlerOverviewSchema = z.object({
  projectId: z.string().min(1),
  days: rangeSchema,
});

export const crawlerPagesSchema = z.object({
  projectId: z.string().min(1),
  days: rangeSchema,
  /** One bot's pages; all bots' when absent. */
  bot: z.string().min(1).max(100).optional(),
});

/** The Crawlers screen's URL: the range and the bot whose pages show. */
export const crawlersSearchSchema = z.object({
  days: rangeSchema.optional().catch(undefined),
  bot: z.string().min(1).max(100).optional().catch(undefined),
});
