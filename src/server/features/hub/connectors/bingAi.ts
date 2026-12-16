import { BingAiRepository } from "../index/BingAiRepository";
import { defineConnector } from "../types";

// Seenly growth hub, area B (Index), fork feature (see FORK-CHANGES.md).
// Bing has no API for AI Performance, so this connector is fed by CSV
// uploads on the Index screen (hub_bing_ai_*) and never runs on a
// schedule; "Refresh now" only reports what the uploads hold.

export const bingAiConnector = defineConnector({
  id: "bing_ai",
  label: "Bing AI Performance",
  description:
    "How often Copilot and Bing's AI answers cite the site's pages, from the AI Performance exports you upload on the Index screen.",
  cadence: { every: "manual" },
  available: true,
  run: async ({ project }) => {
    const imports = await BingAiRepository.listImports(project.id);
    const newest = imports.reduce<string | null>(
      (found, entry) =>
        entry.periodEnd && (!found || entry.periodEnd > found)
          ? entry.periodEnd
          : found,
      null,
    );
    return {
      rowsWritten: 0,
      dataThrough: newest ?? null,
      message:
        imports.length === 0
          ? "No exports uploaded yet: upload one on the Index screen."
          : `${imports.length} exports uploaded`,
    };
  },
});
