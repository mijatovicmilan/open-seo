import { z } from "zod";

// Seenly growth hub, breakdowns (fork feature, see FORK-CHANGES.md): the
// request for visits and search clicks by country, device, browser and OS.

export const hubBreakdownsSchema = z.object({
  projectId: z.string().min(1),
  days: z.union([z.literal(7), z.literal(28), z.literal(90)]),
  /** A hub channel: visits of that channel only (the channel filter). */
  channel: z.string().min(1).max(100).optional(),
});
