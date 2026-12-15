import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { getFlow } from "@/serverFunctions/hub-flow";
import type { FlowRange } from "@/types/schemas/hub-flow";

// Seenly growth hub, Flow (fork feature, see FORK-CHANGES.md): the query
// the Flow screen and the Discovery drawer's strip share, and its types.

export type FlowResult = Awaited<ReturnType<typeof getFlow>>;
export type Flow = Extract<FlowResult, { ok: true }>["value"];
export type FlowStep = Flow["steps"][number];
export type FlowPage = Flow["pages"][number];

export function flowOptions(
  projectId: string,
  days: FlowRange,
  path: string | null = null,
) {
  return queryOptions({
    queryKey: ["hubFlow", projectId, days, path] as const,
    queryFn: () =>
      getFlow({ data: { projectId, days, ...(path ? { path } : {}) } }),
    staleTime: 60_000,
    // The range switch keeps the last flow on screen until the new one
    // lands.
    placeholderData: keepPreviousData,
  });
}
