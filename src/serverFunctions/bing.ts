import { createServerFn } from "@tanstack/react-start";
import { hasOrgPermission } from "@/lib/org-permissions";
import { requireOrgPermission } from "@/server/auth/org-gate";
import {
  BingService,
  BingSetupError,
} from "@/server/features/bing/services/BingService";
import { BingSearchService } from "@/server/features/bing/services/BingSearchService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import {
  bingProjectSchema,
  bingSearchSchema,
  connectBingSchema,
  listBingSitesSchema,
  replaceBingKeySchema,
} from "@/types/schemas/bing";

// Bing Webmaster Tools connection (fork feature, FORK-CHANGES.md). The
// `projectId` in each validator triggers project authorization in the
// middleware. Setup and Bing refusals come back as data: the app's error
// path strips thrown messages, and the owner needs the reason. API keys
// arrive here only to be checked or stored; nothing returns or logs them.

type Result<T> = { ok: true; value: T } | { ok: false; message: string };

async function asResult<T>(work: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (error instanceof BingSetupError) {
      return { ok: false, message: error.message };
    }
    throw error;
  }
}

const MANAGE: { integration: "manage"[] } = { integration: ["manage"] };

export const getBingConnection = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(bingProjectSchema)
  .handler(async ({ context }) => ({
    ...(await BingService.getView(context.projectId, context.organizationId)),
    canManage: hasOrgPermission(context.role, MANAGE),
  }));

export const listBingSites = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(listBingSitesSchema)
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, MANAGE);
    return asResult(() =>
      BingService.listSites(
        context.organizationId,
        context.projectId,
        context.project.domain ?? null,
        data.key,
      ),
    );
  });

export const connectBing = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(connectBingSchema)
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, MANAGE);
    return asResult(() =>
      BingService.connect({
        organizationId: context.organizationId,
        projectId: context.projectId,
        key: data.key,
        siteUrl: data.siteUrl,
      }),
    );
  });

export const replaceBingKey = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(replaceBingKeySchema)
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, MANAGE);
    return asResult(() =>
      BingService.replaceKey({
        organizationId: context.organizationId,
        projectId: context.projectId,
        apiKey: data.apiKey,
      }),
    );
  });

export const disconnectBing = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(bingProjectSchema)
  .handler(async ({ context }) => {
    requireOrgPermission(context, MANAGE);
    return asResult(() =>
      BingService.disconnect({
        organizationId: context.organizationId,
        projectId: context.projectId,
      }),
    );
  });

export const getBingDataSummary = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(bingProjectSchema)
  .handler(async ({ context }) =>
    asResult(() =>
      BingService.getDataSummary({
        organizationId: context.organizationId,
        projectId: context.projectId,
      }),
    ),
  );

/** Bing's stored numbers for a Search Insights period; null when the project
 *  has no Bing connection. Syncs first when the stored copy is a day old. */
export const getBingSearch = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(bingSearchSchema)
  .handler(async ({ data, context }) =>
    BingSearchService.getSearch(context.projectId, {
      current: data.current,
      previous: data.previous,
      chart: data.chart,
    }),
  );
