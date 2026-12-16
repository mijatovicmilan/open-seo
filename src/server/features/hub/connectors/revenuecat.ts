import { z } from "zod";
import { checkRevenuecat, readRevenuecatDays } from "../revenue/revenuecatApi";
import { RevenueService } from "../revenue/RevenueService";
import { defineConnector, HubSetupError } from "../types";

// Seenly growth hub, area E (fork feature, see FORK-CHANGES.md):
// RevenueCat's daily charts (API v2) into hub_revenue_daily, every hour.
// Written from RevenueCat's API reference without a key to try it on:
// untested against a real project.

export const revenuecatConnector = defineConnector({
  id: "revenuecat",
  label: "RevenueCat",
  description:
    "New subscriptions, trials, revenue and refunds from the apps, per day.",
  cadence: { every: "hour" },
  available: true,
  credential: {
    provider: "revenuecat",
    label: "RevenueCat secret API key (v2)",
    help: "Project settings → API keys: a v2 secret key with the charts_metrics:charts:read permission.",
    fields: [
      { name: "apiKey", label: "Secret API key", env: "REVENUECAT_API_KEY" },
    ],
  },
  config: {
    fields: [
      {
        name: "projectId",
        label: "RevenueCat project ID",
        placeholder: "proj1ab2c3d4",
        help: "In the RevenueCat dashboard's URL and project settings.",
      },
    ],
    schema: z.object({
      projectId: z
        .string({ error: "Give the RevenueCat project ID." })
        .min(1, "Give the RevenueCat project ID."),
    }),
  },
  check: async ({ secret, config }) => {
    if (!secret) throw new HubSetupError("RevenueCat needs a secret API key.");
    await checkRevenuecat(secret, config.projectId);
  },
  run: async (ctx) => {
    const { secret, config } = ctx;
    if (!secret) throw new HubSetupError("RevenueCat needs a secret API key.");
    return RevenueService.sync(ctx, "revenuecat", (from, to) =>
      readRevenuecatDays(secret, config.projectId, from, to),
    );
  },
});
