// Seenly growth hub (fork feature, see FORK-CHANGES.md): the connector ids,
// the area each belongs to and the screen each area fills. Shared by the
// database enums, the server registry and the screens, so all three agree.

export const HUB_AREAS = [
  "core",
  "crawlers",
  "index",
  "traffic",
  "stores",
  "revenue",
  "quality",
] as const;
export type HubArea = (typeof HUB_AREAS)[number];

export const HUB_CONNECTOR_IDS = [
  "sitemap",
  "cloudflare",
  "gsc_ai",
  "url_inspection",
  "bing_index",
  "bing_ai",
  "posthog_traffic",
  "app_store",
  "google_play",
  "revenuecat",
  "paddle",
  "crux",
  "sentry",
  "insights",
] as const;
export type HubConnectorId = (typeof HUB_CONNECTOR_IDS)[number];

export const HUB_CONNECTOR_AREA: Record<HubConnectorId, HubArea> = {
  sitemap: "core",
  cloudflare: "crawlers",
  gsc_ai: "index",
  url_inspection: "index",
  bing_index: "index",
  bing_ai: "index",
  posthog_traffic: "traffic",
  app_store: "stores",
  google_play: "stores",
  revenuecat: "revenue",
  paddle: "revenue",
  crux: "quality",
  sentry: "quality",
  insights: "core",
};

/** Org-level stored keys, one kind per external account type. */
export const HUB_CREDENTIAL_PROVIDERS = [
  "cloudflare",
  "app_store_connect",
  "google_play",
  "revenuecat",
  "paddle",
  "sentry",
  "crux",
] as const;
export type HubCredentialProvider = (typeof HUB_CREDENTIAL_PROVIDERS)[number];

export const HUB_RUN_STATUSES = ["running", "ok", "error"] as const;
export type HubRunStatus = (typeof HUB_RUN_STATUSES)[number];

export const HUB_RUN_TRIGGERS = ["schedule", "manual"] as const;
export type HubRunTrigger = (typeof HUB_RUN_TRIGGERS)[number];

export function connectorsInArea(area: HubArea): HubConnectorId[] {
  return HUB_CONNECTOR_IDS.filter((id) => HUB_CONNECTOR_AREA[id] === area);
}
