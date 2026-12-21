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

const rangeSchema = z.union([z.literal(7), z.literal(28), z.literal(90)]);

export const trafficOverviewSchema = z.object({
  projectId: z.string().min(1),
  days: rangeSchema,
  /** ISO-2: add that country's visits per day (the country filter). */
  country: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .optional(),
  /** A hub channel ("Direct", AI_CHANNEL): the channel filter. */
  channel: z.string().min(1).max(100).optional(),
});

export const attributionStatusSchema = z.object({
  projectId: z.string().min(1),
});

/** The Traffic screen's URL: the range, 28 days when absent. */
export const trafficSearchSchema = z.object({
  days: rangeSchema.optional().catch(undefined),
});
