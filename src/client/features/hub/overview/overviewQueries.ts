import { queryOptions } from "@tanstack/react-query";
import { getNewErrors } from "@/serverFunctions/hub-quality";

// Seenly growth hub, dashboard overview (fork feature, see
// FORK-CHANGES.md): the overview's own query. The flow, traffic, inbox and
// sources queries are the screens' own, so the screens open warm.

/** The dashboard's range, as its Search panel's: the last 28 days against
 *  the 28 before. */
export const OVERVIEW_DAYS = 28;

export function newErrorsOptions(projectId: string) {
  return queryOptions({
    queryKey: ["hubNewErrors", projectId, OVERVIEW_DAYS] as const,
    queryFn: () => getNewErrors({ data: { projectId, days: OVERVIEW_DAYS } }),
    staleTime: 60_000,
  });
}
