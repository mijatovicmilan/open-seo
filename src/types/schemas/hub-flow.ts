import { z } from "zod";

// Seenly growth hub, Flow (fork feature, see FORK-CHANGES.md): the path
// from being found to paying, for a project or one page. The request, and
// the step, channel and group names client and server share.

export const FLOW_RANGES = [7, 28, 90] as const;
export type FlowRange = (typeof FLOW_RANGES)[number];

export const FLOW_STEPS = [
  "found",
  "indexed",
  "shown",
  "visited",
  "clicked",
  "signed_up",
  "store",
  "paying",
] as const;
export type FlowStepId = (typeof FLOW_STEPS)[number];

/** Where a visit, click or signup came from. "unknown": PostHog could not
 *  tell, or a signup has no click to credit. */
export const FLOW_CHANNELS = [
  "ai",
  "google",
  "bing",
  "other_search",
  "direct",
  "referral_social",
  "other",
  "unknown",
] as const;
export type FlowChannel = (typeof FLOW_CHANNELS)[number];

export const FLOW_CHANNEL_LABELS: Record<FlowChannel, string> = {
  ai: "AI assistants",
  google: "Google",
  bing: "Bing",
  other_search: "Other search",
  direct: "Direct",
  referral_social: "Referral and social",
  other: "Other",
  unknown: "Unknown",
};

/** The by-channel split shown beside the steps that can be attributed. */
export const FLOW_GROUPS = ["ai", "google", "bing", "direct", "other"] as const;
export type FlowGroup = (typeof FLOW_GROUPS)[number];

/** The clicked step's unit while PostHog key events stand in for clicks
 *  (no event has carried click_id yet). */
export const KEY_EVENTS_UNIT = "key events (fallback)";

export const flowSchema = z.object({
  projectId: z.string().min(1),
  days: z.union([z.literal(7), z.literal(28), z.literal(90)]),
  /** One page's flow; the whole site's when absent. */
  path: z.string().trim().min(1).max(2_000).optional(),
});
