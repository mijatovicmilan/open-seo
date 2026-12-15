import { z } from "zod";
import { defineConnector } from "../types";

// Seenly growth hub, area F (Quality). OWNED BY AREA F: fill in run().
// Sentry issues and releases into hub_sentry_issues and hub_annotations.
// Stub until area F builds it.

export const sentryConnector = defineConnector({
  id: "sentry",
  label: "Sentry",
  description:
    "New errors and releases, marked on the charts so a drop can be traced to a deploy.",
  cadence: { every: "day", afterHourUtc: 6 },
  available: false,
  credential: {
    provider: "sentry",
    label: "Sentry auth token",
    help: "Sentry → Settings → Auth Tokens: a token with project:read, event:read and org:read.",
    fields: [{ name: "token", label: "Auth token", env: "SENTRY_READ_TOKEN" }],
  },
  config: {
    fields: [
      { name: "orgSlug", label: "Organization slug", env: "SENTRY_ORG_SLUG" },
      { name: "projectSlug", label: "Project slug" },
    ],
    schema: z.object({
      orgSlug: z.string().min(1),
      projectSlug: z.string().min(1),
    }),
  },
  run: async () => ({ message: "Not built yet." }),
});
