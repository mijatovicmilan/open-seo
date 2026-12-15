import { createServerFn } from "@tanstack/react-start";
import { DiscoveryService } from "@/server/features/hub/discovery/DiscoveryService";
import { HubSetupError } from "@/server/features/hub/types";
import { requireProjectContext } from "@/serverFunctions/middleware";
import {
  discoveryPageSchema,
  discoveryPagesSchema,
  discoveryProjectSchema,
  insightActionSchema,
  insightSeenSchema,
} from "@/types/schemas/hub-discovery";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): the
// Discovery screen. `projectId` in each validator triggers project
// authorization in the middleware. Problems the owner can act on come back
// as data (the app's error path strips thrown messages).

/** One row per page, joined from every connected source. */
export const getDiscoveryPages = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(discoveryPagesSchema)
  .handler(({ data, context }) =>
    DiscoveryService.getPages(context.projectId, data.days),
  );

/** One page's timeline and change read. */
export const getDiscoveryPage = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(discoveryPageSchema)
  .handler(({ data, context }) =>
    DiscoveryService.getPage({
      projectId: context.projectId,
      path: data.path,
      days: data.days,
      change: data.change ?? null,
    }),
  );

export const getDiscoveryInbox = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(discoveryProjectSchema)
  .handler(({ context }) => DiscoveryService.getInbox(context.projectId));

export const actOnDiscoveryInsight = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(insightActionSchema)
  .handler(async ({ data, context }) => {
    try {
      await DiscoveryService.actOnInsight({
        projectId: context.projectId,
        id: data.id,
        action: data.action,
        reason: data.reason,
      });
      return { ok: true as const };
    } catch (error) {
      if (error instanceof HubSetupError) {
        return { ok: false as const, message: error.message };
      }
      throw error;
    }
  });

/** The owner opened the inbox: its new insights are seen. */
export const markDiscoveryInsightsSeen = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(insightSeenSchema)
  .handler(({ data, context }) =>
    DiscoveryService.markSeen(context.projectId, data.ids),
  );
