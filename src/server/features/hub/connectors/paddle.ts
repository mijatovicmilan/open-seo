import { z } from "zod";
import {
  checkPaddle,
  paddleEnvironment,
  readPaddleFacts,
} from "../revenue/paddleApi";
import { dailyRevenueRows } from "../revenue/revenueDays";
import { RevenueService } from "../revenue/RevenueService";
import { defineConnector, HubSetupError } from "../types";

// Seenly growth hub, area E (fork feature, see FORK-CHANGES.md): Paddle
// Billing into hub_revenue_daily, every hour. Read only: subscriptions,
// completed transactions and approved refunds; the daily numbers are
// worked out here (revenue/revenueDays.ts). A Stripe connector is this
// file with its own reader.

export const paddleConnector = defineConnector({
  id: "paddle",
  label: "Paddle",
  description:
    "New subscriptions, trials, revenue and refunds from the website, per day.",
  cadence: { every: "hour" },
  available: true,
  credential: {
    provider: "paddle",
    label: "Paddle API key",
    help: "Paddle → Developer tools → Authentication: an API key with read access to subscriptions, transactions and adjustments.",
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
        help: "Only for older keys: newer keys say which environment they belong to. Sandbox when left empty.",
      },
    ],
    schema: z.object({
      environment: z.enum(["sandbox", "live"]).default("sandbox"),
    }),
  },
  testData: ({ secret, config }) =>
    paddleEnvironment(secret, config.environment) === "sandbox",
  check: async ({ secret, config }) => {
    if (!secret) throw new HubSetupError("Paddle needs an API key.");
    await checkPaddle(secret, paddleEnvironment(secret, config.environment));
  },
  run: async (ctx) => {
    const { secret, config } = ctx;
    if (!secret) throw new HubSetupError("Paddle needs an API key.");
    const environment = paddleEnvironment(secret, config.environment);
    return RevenueService.sync(
      ctx,
      "paddle",
      async (from, to) =>
        dailyRevenueRows(
          await readPaddleFacts(secret, environment, from),
          from,
          to,
        ),
      environment === "sandbox",
    );
  },
});
