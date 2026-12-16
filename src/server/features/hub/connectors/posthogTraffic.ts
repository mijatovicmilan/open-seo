import { needsPosthog } from "../linkedNeeds";
import { syncPosthogTraffic } from "../traffic/trafficSync";
import { defineConnector } from "../types";

// Seenly growth hub, area C (Traffic). Hourly: page x channel daily visits
// into hub_traffic_daily, and the first site event carrying a click_id and
// the first account_created per click_id into hub_cta_clicks / hub_signups,
// read over HogQL with the project's PostHog analytics source. On by default: it needs nothing but that source.

export const posthogTrafficConnector = defineConnector({
  id: "posthog_traffic",
  label: "PostHog traffic",
  description:
    "Visits per page and channel (AI assistants included) and the signups each page's calls to action lead to.",
  cadence: { every: "hour" },
  available: true,
  defaultOn: true,
  needs: ({ project }) => needsPosthog(project.id),
  run: syncPosthogTraffic,
});
