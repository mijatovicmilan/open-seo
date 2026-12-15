import { createServerFn } from "@tanstack/react-start";
import { QualityService } from "@/server/features/hub/quality/QualityService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { hubQualitySchema, newErrorsSchema } from "@/types/schemas/hub-quality";

// Seenly growth hub, area F (Quality, fork feature, see FORK-CHANGES.md):
// the Quality screen's data. `projectId` in the validator triggers project
// authorization in the middleware.

export const getQualityOverview = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(hubQualitySchema)
  .handler(async ({ context }) =>
    QualityService.getOverview(context.projectId),
  );

/** The dashboard's new-errors number: Sentry issues first seen in the
 *  range, against the range before. */
export const getNewErrors = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(newErrorsSchema)
  .handler(async ({ data, context }) =>
    QualityService.getNewErrors(context.projectId, data.days),
  );
