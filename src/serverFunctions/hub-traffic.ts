import { createServerFn } from "@tanstack/react-start";
import { TrafficService } from "@/server/features/hub/traffic/TrafficService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import {
  attributionStatusSchema,
  trafficOverviewSchema,
} from "@/types/schemas/hub-traffic";

// Seenly growth hub, Traffic (fork feature, see FORK-CHANGES.md): the
// Traffic screen. `projectId` in the validator triggers project
// authorization in the middleware. Reads stored rows only; the
// posthog_traffic connector fills them.

export const getTrafficOverview = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(trafficOverviewSchema)
  .handler(async ({ data, context }) =>
    TrafficService.getOverview(
      context.projectId,
      data.days,
      data.country ?? null,
      data.channel ?? null,
    ),
  );

/** The Attribution card in Settings → Integrations: what the site and the
 *  app send, from the stored clicks and signups. */
export const getAttributionStatus = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(attributionStatusSchema)
  .handler(async ({ context }) =>
    TrafficService.getAttribution(context.projectId),
  );
