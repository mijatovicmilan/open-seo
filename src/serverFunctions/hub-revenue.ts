import { createServerFn } from "@tanstack/react-start";
import { RevenueService } from "@/server/features/hub/revenue/RevenueService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { hubRevenueSchema } from "@/types/schemas/hub-revenue";

// Seenly growth hub, area E (fork feature, see FORK-CHANGES.md): the
// Revenue screen's daily rows. `projectId` in the validator triggers
// project authorization in the middleware.

export const getHubRevenue = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(hubRevenueSchema)
  .handler(async ({ data, context }) =>
    RevenueService.listRecent(context.projectId, data.days),
  );
