import { needsSearchConsole } from "../linkedNeeds";
import { defineConnector } from "../types";

// Seenly growth hub, area B (Index). OWNED BY AREA B: fill in run().
// Works through hub_url_inspection_queue a few URLs per tick (quota 2000
// per property per day, 600 per minute) into hub_url_inspections. Stub
// until area B builds it.

export const urlInspectionConnector = defineConnector({
  id: "url_inspection",
  label: "Google URL Inspection",
  description:
    "Whether Google has indexed each page, when it last crawled it and which canonical it chose.",
  cadence: { every: "tick" },
  available: false,
  needs: ({ project }) => needsSearchConsole(project.id),
  run: async () => ({ message: "Not built yet." }),
});
