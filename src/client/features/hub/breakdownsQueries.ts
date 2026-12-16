import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { getHubBreakdowns } from "@/serverFunctions/hub-breakdowns";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): visits and search
// clicks by country, device, browser and OS, for the breakdown cards.

export type HubBreakdowns = Awaited<ReturnType<typeof getHubBreakdowns>>;

export function hubBreakdownsOptions(projectId: string, days: 7 | 28 | 90) {
  return queryOptions({
    queryKey: ["hubBreakdowns", projectId, days] as const,
    queryFn: () => getHubBreakdowns({ data: { projectId, days } }),
    staleTime: 60_000,
    // The range switch keeps the last numbers on screen until the new ones land.
    placeholderData: keepPreviousData,
  });
}
