import { createServerFn } from "@tanstack/react-start";
import { BreakdownsService } from "@/server/features/hub/breakdowns/BreakdownsService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { hubBreakdownsSchema } from "@/types/schemas/hub-breakdowns";

// Seenly growth hub, breakdowns (fork feature, see FORK-CHANGES.md): visits
// and search clicks by country, device, browser and OS for the hub
// screens' breakdown cards. `projectId` in the validator triggers project
// authorization in the middleware. Reads stored rows only.

export const getHubBreakdowns = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(hubBreakdownsSchema)
  .handler(async ({ data, context }) =>
    BreakdownsService.getBreakdowns(
      context.projectId,
      data.days,
      data.channel ?? null,
    ),
  );
