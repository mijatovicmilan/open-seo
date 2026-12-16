import { z } from "zod";

// Seenly growth hub, area E (fork feature, see FORK-CHANGES.md): the
// Revenue screen's request and URL.

export const HUB_REVENUE_RANGES = [7, 28, 90] as const;
export type HubRevenueRange = (typeof HUB_REVENUE_RANGES)[number];

const rangeSchema = z.union([z.literal(7), z.literal(28), z.literal(90)]);

export const hubRevenueSchema = z.object({
  projectId: z.string().min(1),
  days: rangeSchema,
});

/** The Revenue screen's URL: the range, 28 days when absent. */
export const hubRevenueSearchSchema = z.object({
  days: rangeSchema.optional().catch(undefined),
});
