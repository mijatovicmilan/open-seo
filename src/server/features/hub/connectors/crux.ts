import { defineConnector } from "../types";

// Seenly growth hub, area F (Quality). OWNED BY AREA F: fill in run().
// CrUX History API for the origin and the top pages into hub_crux_history,
// and notable changes into hub_annotations. Stub until area F builds it.

export const cruxConnector = defineConnector({
  id: "crux",
  label: "Chrome UX Report",
  description:
    "Real visitors' Core Web Vitals for the site and its top pages, week by week.",
  cadence: { every: "day", afterHourUtc: 6 },
  available: false,
  credential: {
    provider: "crux",
    label: "Google API key with the Chrome UX Report API",
    help: "Google Cloud console → APIs & Services: enable the Chrome UX Report API and create an API key.",
    fields: [{ name: "apiKey", label: "API key", env: "GOOGLE_API_KEY" }],
  },
  run: async () => ({ message: "Not built yet." }),
});
