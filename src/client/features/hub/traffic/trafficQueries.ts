import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { getTrafficOverview } from "@/serverFunctions/hub-traffic";
import { AI_CHANNEL, type TrafficRange } from "@/types/schemas/hub-traffic";

// Seenly growth hub, Traffic (fork feature, see FORK-CHANGES.md): the
// Traffic screen's one query, and the channel colours its parts share.

export type TrafficOverview = Awaited<ReturnType<typeof getTrafficOverview>>;

export function trafficOverviewOptions(projectId: string, days: TrafficRange) {
  return queryOptions({
    queryKey: ["hubTraffic", projectId, days] as const,
    queryFn: () => getTrafficOverview({ data: { projectId, days } }),
    staleTime: 60_000,
    // The range switch keeps the last numbers on screen until the new ones land.
    placeholderData: keepPreviousData,
  });
}

/** Channels with their own colour, in the order they stack; everything
 *  else is "Other". */
export const CHANNEL_COLORS: ReadonlyArray<{ channel: string; color: string }> =
  [
    { channel: AI_CHANNEL, color: "var(--chart-1)" },
    { channel: "Organic Search", color: "var(--chart-2)" },
    { channel: "Direct", color: "var(--chart-3)" },
    { channel: "Referral", color: "var(--chart-4)" },
    { channel: "Organic Social", color: "var(--chart-5)" },
  ];
export const OTHER_COLOR =
  "color-mix(in oklab, var(--o-ink-3) 55%, transparent)";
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
