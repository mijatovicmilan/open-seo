import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { getTrafficOverview } from "@/serverFunctions/hub-traffic";
import type { TrafficRange } from "@/types/schemas/hub-traffic";
import type { FlowResult, FlowStep } from "../flow/flowQueries";

// Seenly growth hub, Traffic (fork feature, see FORK-CHANGES.md): the
// Traffic screen's one query (channel names and colours: viz/channels.ts).

export type TrafficOverview = Awaited<ReturnType<typeof getTrafficOverview>>;

/** `country` (ISO-2) adds that country's visits per day; `channel`
 *  narrows what is not already split per channel to that one. */
export function trafficOverviewOptions(
  projectId: string,
  days: TrafficRange,
  country: string | null = null,
  channel: string | null = null,
) {
  return queryOptions({
    queryKey: ["hubTraffic", projectId, days, country, channel] as const,
    queryFn: () =>
      getTrafficOverview({
        data: {
          projectId,
          days,
          ...(country ? { country } : {}),
          ...(channel ? { channel } : {}),
        },
      }),
    staleTime: 60_000,
    // The range switch keeps the last numbers on screen until the new ones land.
    placeholderData: keepPreviousData,
  });
}

/** The flow's clicked and signed-up steps for the same range, so the
 *  Traffic screen counts clicks and signups as Flow and the dashboard do
 *  (with the key-event fallback until click_id arrives). Undefined while
 *  it loads, null when it could not be read. */
export type FlowPeople = { clicked: FlowStep; signedUp: FlowStep };

export function flowPeople(
  result: FlowResult | undefined,
  failed: boolean,
): FlowPeople | null | undefined {
  if (!result) return failed ? null : undefined;
  if (!result.ok) return null;
  const step = (id: FlowStep["id"]) =>
    result.value.steps.find((entry) => entry.id === id);
  const clicked = step("clicked");
  const signedUp = step("signed_up");
  return clicked && signedUp ? { clicked, signedUp } : null;
}
