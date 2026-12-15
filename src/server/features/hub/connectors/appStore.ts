import { z } from "zod";
import { defineConnector } from "../types";

// Seenly growth hub, area D (Stores). OWNED BY AREA D: fill in run().
// App Store Connect Analytics Reports API (an ongoing report request,
// kept in the connector's state): discovery and engagement by source type
// and campaign into hub_store_daily. Stub until area D builds it.
// The key file cannot be read from disk in a Worker: the private key is
// pasted (or set as APP_STORE_CONNECT_PRIVATE_KEY in .env).

export const appStoreConnector = defineConnector({
  id: "app_store",
  label: "App Store",
  description:
    "App Store impressions, product page views and downloads by source and campaign.",
  cadence: { every: "day", afterHourUtc: 8 },
  available: false,
  credential: {
    provider: "app_store_connect",
    label: "App Store Connect API key",
    help: "Users and Access → Integrations → App Store Connect API: a key with the Sales and Reports or Admin role.",
    fields: [
      { name: "keyId", label: "Key ID", env: "APP_STORE_CONNECT_KEY_ID" },
      {
        name: "issuerId",
        label: "Issuer ID",
        env: "APP_STORE_CONNECT_ISSUER_ID",
      },
      {
        name: "privateKey",
        label: "Private key (.p8 contents)",
        multiline: true,
        env: "APP_STORE_CONNECT_PRIVATE_KEY",
      },
    ],
  },
  config: {
    fields: [
      { name: "appId", label: "Apple app ID", placeholder: "6825651429" },
    ],
    schema: z.object({
      appId: z.string().regex(/^\d+$/, "The Apple app ID is a number."),
    }),
  },
  run: async () => ({ message: "Not built yet." }),
});
