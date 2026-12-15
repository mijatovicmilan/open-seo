import { z } from "zod";
import { defineConnector } from "../types";

// Seenly growth hub, area D (Stores). OWNED BY AREA D: fill in run().
// Google Play statistics CSVs from the developer account's Cloud Storage
// bucket (installs by traffic source and UTM) into hub_store_daily. Stub
// until area D builds it.

export const googlePlayConnector = defineConnector({
  id: "google_play",
  label: "Google Play",
  description:
    "Google Play store listing visitors and installs by traffic source and campaign.",
  cadence: { every: "day", afterHourUtc: 8 },
  available: false,
  credential: {
    provider: "google_play",
    label: "Google Cloud service account key",
    help: "A service account invited to the Play Console with access to reports; paste its JSON key.",
    fields: [
      {
        name: "serviceAccountJson",
        label: "Service account JSON",
        multiline: true,
        env: "GOOGLE_PLAY_SERVICE_ACCOUNT_JSON",
      },
    ],
  },
  config: {
    fields: [
      {
        name: "bucket",
        label: "Reports bucket",
        placeholder: "pubsite_prod_rev_…",
        env: "GOOGLE_PLAY_REPORTS_BUCKET",
      },
      {
        name: "packageName",
        label: "Package name",
        placeholder: "com.example.app",
        env: "GOOGLE_PLAY_PACKAGE_NAME",
      },
    ],
    schema: z.object({
      bucket: z.string().min(1),
      packageName: z.string().min(1),
    }),
  },
  run: async () => ({ message: "Not built yet." }),
});
