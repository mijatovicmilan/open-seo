import { z } from "zod";

// Seenly growth hub, area E (fork feature, see FORK-CHANGES.md): the
// Revenue screen's request.

export const HUB_REVENUE_RANGES = [7, 28, 90] as const;
export type HubRevenueRange = (typeof HUB_REVENUE_RANGES)[number];

export const hubRevenueSchema = z.object({
  projectId: z.string().min(1),
  days: z.union([z.literal(7), z.literal(28), z.literal(90)]),
});
