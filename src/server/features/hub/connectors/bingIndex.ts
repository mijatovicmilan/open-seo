import { syncBingIndex } from "../index/bingIndexSync";
import { needsBing } from "../linkedNeeds";
import { defineConnector } from "../types";

// Seenly growth hub, area B (Index), fork feature (see FORK-CHANGES.md):
// Bing GetUrlInfo per page into hub_bing_url_info, read with the project's
// Bing Webmaster Tools connection. Each page's Bing state also uses Bing's
// page impressions, which the Bing sync already stores.

export const bingIndexConnector = defineConnector({
  id: "bing_index",
  label: "Bing index",
  description:
    "Which pages Bing has crawled and which it has proven indexed by showing them in results.",
  cadence: { every: "day", afterHourUtc: 5 },
  available: true,
  defaultOn: true,
  needs: ({ project }) => needsBing(project.id),
  run: ({ project, now }) => syncBingIndex({ projectId: project.id, now }),
});
