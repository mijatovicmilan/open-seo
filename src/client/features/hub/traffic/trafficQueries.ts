import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { getTrafficOverview } from "@/serverFunctions/hub-traffic";
import { AI_CHANNEL, type TrafficRange } from "@/types/schemas/hub-traffic";
import type { FlowResult, FlowStep } from "../flow/flowQueries";

// Seenly growth hub, Traffic (fork feature, see FORK-CHANGES.md): the
// Traffic screen's one query, and the channel colours its parts share.

export type TrafficOverview = Awaited<ReturnType<typeof getTrafficOverview>>;

/** `country` (ISO-2) adds that country's visits per day. */
export function trafficOverviewOptions(
  projectId: string,
  days: TrafficRange,
  country: string | null = null,
) {
  return queryOptions({
    queryKey: ["hubTraffic", projectId, days, country] as const,
    queryFn: () =>
      getTrafficOverview({
        data: { projectId, days, ...(country ? { country } : {}) },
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

/** Channels with their own colour, in the order they stack; everything
 *  else is "Other". The same order as the hub's channel groups elsewhere
 *  (AI first, then search, direct, referral, social). */
export const CHANNEL_COLORS: ReadonlyArray<{ channel: string; color: string }> =
  [
    { channel: AI_CHANNEL, color: "var(--o-chart-1)" },
    { channel: "Organic Search", color: "var(--o-chart-2)" },
    { channel: "Direct", color: "var(--o-chart-3)" },
    { channel: "Referral", color: "var(--o-chart-4)" },
    { channel: "Organic Social", color: "var(--o-chart-5)" },
  ];
export const OTHER_COLOR = "var(--o-chart-other)";
export const OTHER_CHANNEL = "Other";

export function channelColor(channel: string): string {
  return (
    CHANNEL_COLORS.find((entry) => entry.channel === channel)?.color ??
    OTHER_COLOR
  );
}

export function percent(part: number, whole: number): string {
  if (whole <= 0) return "–";
  const value = (part / whole) * 100;
  return `${value > 0 && value < 1 ? "<1" : Math.round(value)}%`;
}
