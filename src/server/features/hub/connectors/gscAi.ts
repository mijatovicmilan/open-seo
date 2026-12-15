import { needsSearchConsole } from "../linkedNeeds";
import { defineConnector } from "../types";

// Seenly growth hub, area B (Index). OWNED BY AREA B: fill in run().
// Search Console's generativeAi scope (web, webMultimodal, discover) into
// hub_gsc_ai_daily_totals / _pages, through the project's existing Search
// Console connection. Stub until area B builds it.

export const gscAiConnector = defineConnector({
  id: "gsc_ai",
  label: "Google AI search",
  description:
    "Clicks and impressions from Google's AI features (AI Overviews, AI Mode, Discover) per page, from Search Console.",
  cadence: { every: "day", afterHourUtc: 4 },
  available: false,
  needs: ({ project }) => needsSearchConsole(project.id),
  run: async () => ({ message: "Not built yet." }),
});
