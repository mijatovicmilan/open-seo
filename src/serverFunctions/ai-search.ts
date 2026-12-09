import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getBrandLookup } from "@/server/features/ai-search/services/brandLookup";
import { explorePrompt as runExplorePrompt } from "@/server/features/ai-search/services/promptExplorer";
import { assertPaidAiSearchPlan } from "@/server/features/ai-search/services/access";
import { requireProjectContext } from "@/serverFunctions/middleware";
import {
  brandLookupInputSchema,
  promptExplorerInputSchema,
} from "@/types/schemas/ai-search";

export const lookupBrand = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(brandLookupInputSchema)
  .handler(async ({ data, context }) => {
    await assertPaidAiSearchPlan(context.organizationId, "Brand Lookup");
    return getBrandLookup(
      {
        ...data,
        confirmed: data.confirmed ?? false,
        projectId: context.projectId,
        locationCode: context.project.locationCode,
        languageCode: context.project.languageCode,
      },
      context,
    );
  });

export const explorePrompt = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  // Fork addition (FORK-CHANGES.md): `confirmed`, see assertSpendConfirmed.
  .validator(
    promptExplorerInputSchema.extend({ confirmed: z.boolean().optional() }),
  )
  .handler(async ({ data, context }) => {
    return runExplorePrompt(
      {
        ...data,
        confirmed: data.confirmed ?? false,
        projectId: context.projectId,
      },
      context,
    );
  });
