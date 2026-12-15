import { z } from "zod";

// Seenly growth hub, Stores (fork feature, see FORK-CHANGES.md): the
// Stores screen's request.

export const STORE_RANGE_DAYS = [7, 28, 90] as const;

export const storesOverviewSchema = z.object({
  projectId: z.string().min(1),
  days: z.union(STORE_RANGE_DAYS.map((days) => z.literal(days))),
});
