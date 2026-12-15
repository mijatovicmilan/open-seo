import { queryOptions } from "@tanstack/react-query";
import { getFlow } from "@/serverFunctions/hub-flow";
import { getNewErrors } from "@/serverFunctions/hub-quality";

// Seenly growth hub, dashboard overview (fork feature, see
// FORK-CHANGES.md): the overview's own queries. The traffic, inbox and
// sources queries are the screens' own, so the screens open warm.

/** The dashboard's range, as its Search panel's: the last 28 days against
 *  the 28 before. */
export const OVERVIEW_DAYS = 28;

export function overviewFlowOptions(projectId: string) {
  return queryOptions({
    queryKey: ["hubFlow", projectId, "site", OVERVIEW_DAYS] as const,
    queryFn: () => getFlow({ data: { projectId, days: OVERVIEW_DAYS } }),
    // The click fallback reads PostHog live: once a minute is enough.
    staleTime: 60_000,
  });
}

export function newErrorsOptions(projectId: string) {
  return queryOptions({
    queryKey: ["hubNewErrors", projectId, OVERVIEW_DAYS] as const,
    queryFn: () => getNewErrors({ data: { projectId, days: OVERVIEW_DAYS } }),
    staleTime: 60_000,
  });
}

/** "/p/…/flow": the Flow screen. */
export const flowHref = (projectId: string) => `/p/${projectId}/flow`;
