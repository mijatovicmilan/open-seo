import { z } from "zod";
import {
  CrawlerSyncService,
  type CloudflareConfig,
} from "../crawlers/CrawlerSyncService";
import { defineConnector } from "../types";

// Seenly growth hub, area A (Crawlers): hourly, re-reading the last three UTC
// days of Cloudflare's httpRequestsAdaptiveGroups (and filling older days
// the plan keeps) into hub_crawler_daily. The work is in
// ../crawlers/CrawlerSyncService.ts.

export const cloudflareConnector = defineConnector<CloudflareConfig>({
  id: "cloudflare",
  label: "Cloudflare",
  description:
    "See which crawlers (search engines, AI training, AI search and AI assistants) read which pages, and what they got back.",
  cadence: { every: "hour" },
  available: true,
  credential: {
    provider: "cloudflare",
    label: "Cloudflare API token",
    help: "Create a token with Zone → Analytics → Read and Zone → Zone → Read for the site's zone.",
    fields: [
      { name: "token", label: "API token", env: "CLOUDFLARE_ANALYTICS_TOKEN" },
    ],
  },
  config: {
    fields: [
      {
        name: "zoneId",
        label: "Zone ID",
        optional: true,
        help: "Found from the project's domain when left empty.",
      },
    ],
    schema: z.object({ zoneId: z.string().optional() }),
  },
  needs: async ({ project }) =>
    project.domain
      ? []
      : [
          {
            code: "domain",
            message: "Give the project its website's domain.",
            href: "/p/$projectId/settings",
          },
        ],
  check: CrawlerSyncService.check,
  run: CrawlerSyncService.sync,
});
