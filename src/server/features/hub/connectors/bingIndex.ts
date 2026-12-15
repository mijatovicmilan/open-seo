import { needsBing } from "../linkedNeeds";
import { defineConnector } from "../types";

// Seenly growth hub, area B (Index). OWNED BY AREA B: fill in run().
// Bing GetUrlInfo per page into hub_bing_url_info, read with the project's
// Bing Webmaster Tools connection. Stub until area B builds it.

export const bingIndexConnector = defineConnector({
  id: "bing_index",
  label: "Bing index",
  description:
    "Which pages Bing has crawled and which it has proven indexed by showing them in results.",
  cadence: { every: "day", afterHourUtc: 5 },
  available: false,
  needs: ({ project }) => needsBing(project.id),
  run: async () => ({ message: "Not built yet." }),
});
