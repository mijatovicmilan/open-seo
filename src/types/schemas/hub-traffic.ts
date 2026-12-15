import { z } from "zod";

// Seenly growth hub, Traffic (fork feature, see FORK-CHANGES.md): the
// Traffic screen's request, and the channel names client and server share.

/** A visit the source registry (or PostHog) knows came from an AI
 *  assistant. Every other channel is PostHog's own $channel_type. */
export const AI_CHANNEL = "AI Assistant";
/** No channel: PostHog could not tell, or a signup has no click to credit. */
export const UNKNOWN_CHANNEL = "Unknown";

export const TRAFFIC_RANGES = [7, 28, 90] as const;
export type TrafficRange = (typeof TRAFFIC_RANGES)[number];

export const trafficOverviewSchema = z.object({
  projectId: z.string().min(1),
  days: z.union([z.literal(7), z.literal(28), z.literal(90)]),
});
