import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { getHubRevenue } from "@/serverFunctions/hub-revenue";
import type { HubRevenueRange } from "@/types/schemas/hub-revenue";

// Seenly growth hub, area E (fork feature, see FORK-CHANGES.md): the
// Revenue screen's daily rows.

export type HubRevenue = Awaited<ReturnType<typeof getHubRevenue>>;
export type HubRevenueRow = HubRevenue["rows"][number];

export function hubRevenueOptions(projectId: string, days: HubRevenueRange) {
  return queryOptions({
    queryKey: ["hubRevenue", projectId, days] as const,
    queryFn: () => getHubRevenue({ data: { projectId, days } }),
    staleTime: 60_000,
    // A new range keeps the old numbers on screen until it lands.
    placeholderData: keepPreviousData,
  });
}
