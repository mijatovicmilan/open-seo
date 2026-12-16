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

export const KIND_LABEL: Record<CrawlerKind, string> = {
  search_engine: "Search engines",
  ai_search: "AI search",
  user_fetch: "AI user fetch",
  training: "AI training",
  probably_ai: "Unconfirmed AI",
  other: "Other bots",
};

/** What "Unconfirmed AI" means, wherever the kind is named. */
export const UNCONFIRMED_AI_NOTE =
  "Bots whose user agent or Cloudflare category points to AI, but no list says who runs them. Not counted in the AI total.";

/** AI reads: the confirmed AI kinds, without "unconfirmed AI". Every screen's
 *  AI crawl count (Overview, Crawlers, Flow, Discovery) uses this one set. */
export const AI_READ_KINDS: ReadonlySet<CrawlerKind> = new Set([
  "training",
  "ai_search",
  "user_fetch",
]);

/** How the requests chart splits its series. */
export const CRAWLER_GROUPINGS = ["kind", "operator", "bot"] as const;
export type CrawlerGrouping = (typeof CRAWLER_GROUPINGS)[number];

/** Stylesheets, scripts, images and fonts: fetched by crawlers that render
 *  pages, but not pages. */
const ASSET =
  /\.(css|m?js|map|png|jpe?g|gif|svg|webp|avif|ico|woff2?|ttf|otf|mp4|webm)$/i;

export function isAssetPath(path: string): boolean {
  return ASSET.test(path);
}

const rangeSchema = z.union([z.literal(7), z.literal(28)]);
const botSchema = z.string().min(1).max(100);

export const crawlerOverviewSchema = z.object({
  projectId: z.string().min(1),
  days: rangeSchema,
  /** One bot's numbers and chart; every bot's when absent. The bot list
   *  always has every bot. */
  bot: botSchema.optional(),
});

export const crawlerPagesSchema = z.object({
  projectId: z.string().min(1),
  days: rangeSchema,
  /** One bot's pages; all bots' when absent. */
  bot: botSchema.optional(),
});

/** The Crawlers screen's URL: the range and the chart's grouping. The bot
 *  filter is the hub's `f` param ("bot:GPTBot"), added by the route. */
export const crawlersSearchSchema = z.object({
  days: rangeSchema.optional().catch(undefined),
  by: z.enum(CRAWLER_GROUPINGS).optional().catch(undefined),
});
