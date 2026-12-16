import type { HubConnectorId } from "@/shared/hubConnectors";
import type { HubConnector } from "../types";
import { sitemapConnector } from "./sitemap";
import { cloudflareConnector } from "./cloudflare";
import { gscAiConnector } from "./gscAi";
import { urlInspectionConnector } from "./urlInspection";
import { bingIndexConnector } from "./bingIndex";
import { bingAiConnector } from "./bingAi";
import { posthogTrafficConnector } from "./posthogTraffic";
import { appStoreConnector } from "./appStore";
import { googlePlayConnector } from "./googlePlay";
import { revenuecatConnector } from "./revenuecat";
import { paddleConnector } from "./paddle";
import { cruxConnector } from "./crux";
import { sentryConnector } from "./sentry";
import { insightsConnector } from "./insights";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): every connector,
// in the order the Sources section lists them. Shared: areas fill in their
// own files and never edit this list.

export const HUB_CONNECTORS: readonly HubConnector[] = [
  sitemapConnector,
  cloudflareConnector,
  gscAiConnector,
  urlInspectionConnector,
  bingIndexConnector,
  bingAiConnector,
  posthogTrafficConnector,
  appStoreConnector,
  googlePlayConnector,
  revenuecatConnector,
  paddleConnector,
  cruxConnector,
  sentryConnector,
  insightsConnector,
];

export function hubConnector(id: HubConnectorId): HubConnector {
  const found = HUB_CONNECTORS.find((connector) => connector.id === id);
  if (!found) throw new Error(`Unknown hub connector: ${id}`);
  return found;
}
