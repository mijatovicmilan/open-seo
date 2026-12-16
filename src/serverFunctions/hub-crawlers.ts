import { createServerFn } from "@tanstack/react-start";
import { CrawlersService } from "@/server/features/hub/crawlers/CrawlersService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import {
  crawlerOverviewSchema,
  crawlerPagesSchema,
} from "@/types/schemas/hub-crawlers";

// Seenly growth hub, Crawlers (fork feature, see FORK-CHANGES.md): the
// Crawlers screen's reads. `projectId` in each validator triggers project
// authorization in the middleware.

/** Bots, status classes and requests per day over the range. */
export const getCrawlerOverview = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(crawlerOverviewSchema)
  .handler(async ({ data, context }) =>
    CrawlersService.getOverview(context.projectId, data.days, data.bot ?? null),
  );

/** Pages crawlers read, with who read them; one bot's when `bot` is set. */
export const getCrawlerPages = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(crawlerPagesSchema)
  .handler(async ({ data, context }) =>
    CrawlersService.getPages(context.projectId, data.days, data.bot ?? null),
  );
