import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireProjectContext } from "./middleware";
import { journeyInput } from "@/types/schemas/growth";
import { GrowthService } from "@/server/features/hub/growth/GrowthService";
import { asSetupResult } from "@/server/features/hub/types";
import { GscHistoryService } from "@/server/features/gsc-history/services/GscHistoryService";

const project = z.object({ projectId: z.string().min(1) });
export const runWebJourney = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(journeyInput)
  .handler(({ context, data }) =>
    asSetupResult(() =>
      GrowthService.journey(context.project, data.days, data.steps),
    ),
  );
export const getProductActivity = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    project.extend({
      days: z.union([z.literal(7), z.literal(30), z.literal(90)]),
    }),
  )
  .handler(({ context, data }) =>
    asSetupResult(() => GrowthService.activity(context.project, data.days)),
  );
export const listExperiments = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(project)
  .handler(({ context }) =>
    GscHistoryService.listAnnotations(context.projectId),
  );
