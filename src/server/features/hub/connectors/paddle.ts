import { z } from "zod";
import { defineConnector } from "../types";

// Seenly growth hub, area E (Revenue). OWNED BY AREA E: fill in run().
// Paddle Billing (sandbox until live): daily new subscriptions, trials,
// revenue and refunds into hub_revenue_daily. Stub until area E builds it.

export const paddleConnector = defineConnector({
  id: "paddle",
  label: "Paddle",
  description:
    "New subscriptions, trials, revenue and refunds from the website, per day.",
  cadence: { every: "hour" },
  available: false,
  credential: {
    provider: "paddle",
    label: "Paddle API key",
    help: "Paddle → Developer tools → Authentication: an API key with read access.",
    fields: [
      { name: "apiKey", label: "API key", env: "PADDLE_SANDBOX_API_KEY" },
    ],
  },
  config: {
    fields: [
      {
        name: "environment",
        label: "Environment",
        placeholder: "sandbox or live",
        optional: true,
        help: "Sandbox when left empty.",
      },
    ],
    schema: z.object({
      environment: z.enum(["sandbox", "live"]).default("sandbox"),
    }),
  },
  run: async () => ({ message: "Not built yet." }),
});
