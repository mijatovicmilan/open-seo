import { createServerFn } from "@tanstack/react-start";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { IndexService } from "@/server/features/hub/index/IndexService";
import { HubSetupError } from "@/server/features/hub/types";
import { requireProjectContext } from "@/serverFunctions/middleware";
import {
  hubBingAiImportSchema,
  hubBingAiUploadSchema,
  hubIndexProjectSchema,
  hubIndexRecheckSchema,
} from "@/types/schemas/hub-index";

// Seenly growth hub, Index (fork feature, see FORK-CHANGES.md): the Index
// screen. `projectId` in each validator triggers project authorization in
// the middleware. Problems the owner can fix come back as data (the app's
// error path strips thrown messages).

type Result<T> = { ok: true; value: T } | { ok: false; message: string };

async function asResult<T>(work: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (error instanceof HubSetupError) {
      return { ok: false, message: error.message };
    }
    throw error;
  }
}

const MANAGE: { integration: "manage"[] } = { integration: ["manage"] };

/** Every page's Google and Bing index state and AI search numbers. */
export const getIndexOverview = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(hubIndexProjectSchema)
  .handler(({ context }) => IndexService.getOverview(context.projectId));

/** Bing AI Performance uploads and what the newest ones hold. */
export const getBingAiOverview = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(hubIndexProjectSchema)
  .handler(({ context }) => IndexService.getBingAi(context.projectId));

/** "Check again": the page goes to the front of the inspection queue. */
export const recheckIndexPage = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(hubIndexRecheckSchema)
  .handler(({ data, context }) =>
    asResult(() => IndexService.recheckPage(context.projectId, data.path)),
  );

export const uploadBingAiExport = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(hubBingAiUploadSchema)
  .handler(({ data, context }) => {
    requireOrgPermission(context, MANAGE);
    return asResult(() =>
      IndexService.importBingAi({
        organizationId: context.organizationId,
        projectId: context.projectId,
        fileName: data.fileName,
        text: data.text,
      }),
    );
  });

export const deleteBingAiExport = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(hubBingAiImportSchema)
  .handler(({ data, context }) => {
    requireOrgPermission(context, MANAGE);
    return asResult(() =>
      IndexService.deleteBingAiImport(context.projectId, data.importId),
    );
  });
