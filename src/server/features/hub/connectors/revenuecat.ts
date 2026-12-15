import { z } from "zod";
import { defineConnector } from "../types";

// Seenly growth hub, area E (Revenue). OWNED BY AREA E: fill in run().
// RevenueCat API v2: daily new subscriptions, trials, revenue and refunds
// into hub_revenue_daily. Stub until area E builds it.

export const revenuecatConnector = defineConnector({
  id: "revenuecat",
  label: "RevenueCat",
  description:
    "New subscriptions, trials, revenue and refunds from the apps, per day.",
  cadence: { every: "hour" },
  available: false,
  credential: {
    provider: "revenuecat",
    label: "RevenueCat secret API key (v2)",
    help: "Project settings → API keys: a v2 secret key with read access to customers and metrics.",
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
      },
    ],
    schema: z.object({ projectId: z.string().min(1) }),
  },
  run: async () => ({ message: "Not built yet." }),
});
