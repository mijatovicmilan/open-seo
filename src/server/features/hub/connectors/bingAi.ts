import { defineConnector } from "../types";

// Seenly growth hub, area B (Index). OWNED BY AREA B. Bing has no API for
// AI Performance, so this connector is fed by CSV uploads (hub_bing_ai_*)
// and never runs on a schedule. Stub until area B builds it.

export const bingAiConnector = defineConnector({
  id: "bing_ai",
  label: "Bing AI Performance",
  description:
    "How often Copilot and Bing's AI answers cite the site's pages, from the AI Performance exports.",
  cadence: { every: "manual" },
  available: false,
  run: async () => ({ message: "Not built yet." }),
});
