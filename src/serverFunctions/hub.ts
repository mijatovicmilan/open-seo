import { createServerFn } from "@tanstack/react-start";
import { hasOrgPermission } from "@/lib/org-permissions";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { HubConnectorService } from "@/server/features/hub/services/HubConnectorService";
import { HubRunner } from "@/server/features/hub/services/HubRunner";
import { HubSetupError } from "@/server/features/hub/types";
import { requireProjectContext } from "@/serverFunctions/middleware";
import {
  connectHubSchema,
  hubConnectorSchema,
  hubProjectSchema,
} from "@/types/schemas/hub";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): the Sources
// section and the screens' Connect states. `projectId` in each validator
// triggers project authorization in the middleware. Setup problems come
// back as data (the app's error path strips thrown messages). Keys arrive
// here only to be checked and stored; nothing returns or logs them.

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

/** Every connector: status, freshness, needs, and its Connect form. */
export const getHubSources = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(hubProjectSchema)
  .handler(async ({ context }) => ({
    sources: await HubConnectorService.getSources(
      context.projectId,
      context.organizationId,
    ),
    canManage: hasOrgPermission(context.role, MANAGE),
  }));

export const connectHubConnector = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(connectHubSchema)
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, MANAGE);
    return asResult(() =>
      HubConnectorService.connect({
        organizationId: context.organizationId,
        projectId: context.projectId,
        connector: data.connector,
        key: data.key,
        config: data.config,
      }),
    );
  });

export const disconnectHubConnector = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(hubConnectorSchema)
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, MANAGE);
    return asResult(() =>
      HubConnectorService.disconnect(context.projectId, data.connector),
    );
  });

/** "Refresh now": one run at once, logged like a scheduled one. */
export const refreshHubConnector = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(hubConnectorSchema)
  .handler(async ({ data, context }) =>
    HubRunner.runNow(context.projectId, data.connector),
  );
