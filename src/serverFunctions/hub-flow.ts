import { createServerFn } from "@tanstack/react-start";
import { FlowService } from "@/server/features/hub/flow/FlowService";
import { OverviewSeriesService } from "@/server/features/hub/flow/overviewSeries";
import { asSetupResult } from "@/server/features/hub/types";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { flowSchema, overviewSeriesSchema } from "@/types/schemas/hub-flow";

// Seenly growth hub, Flow (fork feature, see FORK-CHANGES.md): the path
// from being found to paying, for the project or one page. `projectId` in
// the validator triggers project authorization in the middleware. A bad
// path comes back as data (the app's error path strips thrown messages).

export const getFlow = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(flowSchema)
  .handler(({ data, context }) =>
    asSetupResult(() =>
      FlowService.getFlow({
        projectId: context.projectId,
        days: data.days,
        path: data.path,
      }),
    ),
  );

/** The dashboard overview's headline numbers day by day, for its
 *  sparklines and trend chart. */
export const getOverviewSeries = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(overviewSeriesSchema)
  .handler(({ data, context }) =>
    OverviewSeriesService.getSeries(context.projectId, data.days),
  );
