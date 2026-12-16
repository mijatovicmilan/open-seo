import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import {
  getCrawlerOverview,
  getCrawlerPages,
} from "@/serverFunctions/hub-crawlers";
import type { CrawlerKind, CrawlerRange } from "@/types/schemas/hub-crawlers";

export {
  AI_KINDS,
  isAssetPath as isAsset,
  KIND_LABEL,
} from "@/types/schemas/hub-crawlers";

// Seenly growth hub, Crawlers (fork feature, see FORK-CHANGES.md): the
// Crawlers screen's queries, and how each kind of bot is drawn.

export type CrawlerOverview = Awaited<ReturnType<typeof getCrawlerOverview>>;
export type CrawlerBotRow = CrawlerOverview["bots"][number];
export type CrawlerPages = Awaited<ReturnType<typeof getCrawlerPages>>;
export type CrawlerPageRow = CrawlerPages["pages"][number];

export function crawlerOverviewOptions(
  projectId: string,
  days: CrawlerRange,
  bot: string | null,
) {
  return queryOptions({
    queryKey: ["hubCrawlers", projectId, "overview", days, bot],
    queryFn: () =>
      getCrawlerOverview({
        data: { projectId, days, ...(bot ? { bot } : {}) },
      }),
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

/** One colour per kind, on every chart and pill. */
export const KIND_COLOR: Record<CrawlerKind, string> = {
  search_engine: "var(--o-chart-1)",
  ai_search: "var(--o-chart-3)",
  user_fetch: "var(--o-chart-4)",
  training: "var(--o-chart-2)",
  probably_ai: "var(--o-chart-5)",
  other: "var(--o-chart-other)",
};

/** Ranked operators and bots take the series colours in order. */
export const RANK_COLORS = [
  "var(--o-chart-1)",
  "var(--o-chart-2)",
  "var(--o-chart-3)",
  "var(--o-chart-4)",
  "var(--o-chart-5)",
];

/** "Today", "Yesterday", "3 days ago" for a UTC day, against `today`. */
export function daysAgo(day: string, today: string): string {
  const diff = Math.round((Date.parse(today) - Date.parse(day)) / 86_400_000);
  if (diff <= 0) return "Today";
  if (diff === 1) return "Yesterday";
  return `${diff} days ago`;
}
