import { createServerFn } from "@tanstack/react-start";
import { StoresService } from "@/server/features/hub/stores/StoresService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { storesOverviewSchema } from "@/types/schemas/hub-stores";

// Seenly growth hub, Stores (fork feature, see FORK-CHANGES.md): the Stores
// screen. `projectId` in the validator triggers project authorization in
// the middleware.

export const getStoresOverview = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(storesOverviewSchema)
  .handler(async ({ data, context }) =>
    StoresService.getOverview(context.projectId, data.days),
  );
