import { queryOptions } from "@tanstack/react-query";
import { getOverviewSeries } from "@/serverFunctions/hub-flow";
import { getNewErrors } from "@/serverFunctions/hub-quality";
import { OVERVIEW_DAYS } from "./overviewModel";

// Seenly growth hub, dashboard overview (fork feature, see
// FORK-CHANGES.md): the overview's own query, the headline numbers day by
// day. The flow, traffic, breakdowns, inbox and sources queries are the
// screens' own, so the screens open warm.

export type OverviewSeriesData = Awaited<ReturnType<typeof getOverviewSeries>>;
export type DaySeries = OverviewSeriesData["visits"];

export function overviewSeriesOptions(
  projectId: string,
  days: 7 | 28 | 90 = OVERVIEW_DAYS,
) {
  return queryOptions({
    queryKey: ["hubOverviewSeries", projectId, days] as const,
    queryFn: () => getOverviewSeries({ data: { projectId, days } }),
    staleTime: 60_000,
  });
}

/** Sentry issues first seen in the range, for data health's Sentry row. */
export function newErrorsOptions(projectId: string) {
  return queryOptions({
    queryKey: ["hubNewErrors", projectId, OVERVIEW_DAYS] as const,
    queryFn: () => getNewErrors({ data: { projectId, days: OVERVIEW_DAYS } }),
    staleTime: 60_000,
  });
}
