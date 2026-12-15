import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import {
  getCrawlerOverview,
  getCrawlerPages,
} from "@/serverFunctions/hub-crawlers";
import type { CrawlerKind, CrawlerRange } from "@/types/schemas/hub-crawlers";

// Seenly growth hub, Crawlers (fork feature, see FORK-CHANGES.md): the
// Crawlers screen's queries, and how each kind of bot is named and drawn.

export type CrawlerOverview = Awaited<ReturnType<typeof getCrawlerOverview>>;
export type CrawlerBotRow = CrawlerOverview["bots"][number];
export type CrawlerPages = Awaited<ReturnType<typeof getCrawlerPages>>;
export type CrawlerPageRow = CrawlerPages["pages"][number];

export function crawlerOverviewOptions(projectId: string, days: CrawlerRange) {
  return queryOptions({
    queryKey: ["hubCrawlers", projectId, "overview", days],
    queryFn: () => getCrawlerOverview({ data: { projectId, days } }),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

export function crawlerPagesOptions(
  projectId: string,
  days: CrawlerRange,
  bot: string | null,
) {
  return queryOptions({
    queryKey: ["hubCrawlers", projectId, "pages", days, bot],
    queryFn: () =>
      getCrawlerPages({
        data: { projectId, days, ...(bot ? { bot } : {}) },
      }),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

export const KIND_LABEL: Record<CrawlerKind, string> = {
  search_engine: "Search engines",
  ai_search: "AI search",
  user_fetch: "AI user fetch",
  training: "AI training",
  probably_ai: "Probably AI",
  other: "Other bots",
};

export const KIND_COLOR: Record<CrawlerKind, string> = {
  search_engine: "var(--chart-1)",
  ai_search: "var(--chart-3)",
  user_fetch: "var(--chart-4)",
  training: "var(--chart-2)",
  probably_ai: "var(--chart-5)",
  other: "color-mix(in oklab, var(--o-ink-3) 55%, transparent)",
};

/** AI of any kind, the unconfirmed ones included. */
export const AI_KINDS: readonly CrawlerKind[] = [
  "ai_search",
  "user_fetch",
  "training",
  "probably_ai",
];

/** Stylesheets, scripts, images and fonts: fetched by crawlers that render
 *  pages, but not pages. */
const ASSET =
  /\.(css|m?js|map|png|jpe?g|gif|svg|webp|avif|ico|woff2?|ttf|otf|mp4|webm)$/i;

export function isAsset(path: string): boolean {
  return ASSET.test(path);
}

export function share(part: number, total: number): string {
  if (total <= 0) return "0%";
  const percent = (part / total) * 100;
  return percent > 0 && percent < 1 ? "<1%" : `${Math.round(percent)}%`;
}
