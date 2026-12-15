import { queryOptions } from "@tanstack/react-query";
import {
  getBingAiOverview,
  getIndexOverview,
} from "@/serverFunctions/hub-index";

// Seenly growth hub, Index (fork feature, see FORK-CHANGES.md): the Index
// screen's queries.

export type IndexOverview = Awaited<ReturnType<typeof getIndexOverview>>;
export type IndexPage = IndexOverview["pages"][number];
export type BingAiOverview = Awaited<ReturnType<typeof getBingAiOverview>>;

export function indexOverviewOptions(projectId: string) {
  return queryOptions({
    queryKey: ["hubIndex", projectId] as const,
    queryFn: () => getIndexOverview({ data: { projectId } }),
    staleTime: 60_000,
  });
}

export function bingAiOptions(projectId: string) {
  return queryOptions({
    queryKey: ["hubBingAi", projectId] as const,
    queryFn: () => getBingAiOverview({ data: { projectId } }),
    staleTime: 60_000,
  });
}

/** "Dec 13" (this year) or "Dec 13, 2025"; null stays null. */
export function shortDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
    ...(date.getUTCFullYear() === new Date().getUTCFullYear()
      ? {}
      : { year: "numeric" }),
  });
}
