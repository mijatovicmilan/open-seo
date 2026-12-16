import { utcDay } from "../hubDb";
import { runInspections } from "../index/inspectionSync";
import { needsSearchConsole } from "../linkedNeeds";
import { defineConnector } from "../types";

// Seenly growth hub, area B (Index), fork feature (see FORK-CHANGES.md):
// works through hub_url_inspection_queue 20 URLs an hour (Search Console
// allows 2,000 per property per day and 600 per minute) into
// hub_url_inspections. Every live site page is queued and checked again on
// a schedule; see index/inspectionSync.ts.

export const urlInspectionConnector = defineConnector({
  id: "url_inspection",
  label: "Google URL Inspection",
  description:
    "Whether Google has indexed each page, when it last crawled it and which canonical it chose.",
  cadence: { every: "hour" },
  available: true,
  defaultOn: true,
  needs: ({ project }) => needsSearchConsole(project.id),
  run: async ({ project, now }) => {
    const result = await runInspections(project.id, now);
    return {
      ...result,
      dataThrough: result.rowsWritten > 0 ? utcDay(now) : undefined,
    };
  },
});
