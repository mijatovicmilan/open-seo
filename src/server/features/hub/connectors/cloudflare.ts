import { z } from "zod";
import { defineConnector } from "../types";

// Seenly growth hub, area A (Crawlers). OWNED BY AREA A: fill in run().
// Hourly, re-reading the last 2-3 UTC days of httpRequestsAdaptiveGroups
// (userAgent, clientRequestPath, edgeResponseStatus, verifiedBotCategory)
// into hub_crawler_daily. Stub until area A builds it.

export const cloudflareConnector = defineConnector({
  id: "cloudflare",
  label: "Cloudflare",
  description:
    "See which crawlers (search engines, AI training, AI search and AI assistants) read which pages, and what they got back.",
  cadence: { every: "hour" },
  available: false,
  credential: {
    provider: "cloudflare",
    label: "Cloudflare API token",
    help: "Create a token with Zone → Analytics → Read for the site's zone.",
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
  run: async () => ({ message: "Not built yet." }),
});
