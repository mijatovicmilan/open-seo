import { syncGscAi, type GscAiState } from "../index/gscAiSync";
import { needsSearchConsole } from "../linkedNeeds";
import { defineConnector } from "../types";

// Seenly growth hub, area B (Index), fork feature (see FORK-CHANGES.md):
// Search Console's generativeAi scope (web, webMultimodal, discover) into
// hub_gsc_ai_daily_totals / _pages, through the project's existing Search
// Console connection. Runs for every project with Search Console.

export const gscAiConnector = defineConnector({
  id: "gsc_ai",
  label: "Google AI search",
  description:
    "Clicks and impressions from Google's AI features (AI Overviews, AI Mode, Discover) per page, from Search Console.",
  cadence: { every: "day", afterHourUtc: 4 },
  available: true,
  defaultOn: true,
  needs: ({ project }) => needsSearchConsole(project.id),
  run: async ({ project, state, saveState, now }) => {
    const result = await syncGscAi({
      project,
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the connector's own state, written by the line below
      state: state as GscAiState | null,
      now,
    });
    await saveState(result.state);
    return {
      rowsWritten: result.rowsWritten,
      dataThrough: result.dataThrough,
      message: result.message,
    };
  },
});
