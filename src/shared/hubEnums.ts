// Seenly growth hub (fork feature, see FORK-CHANGES.md): the value sets of
// the hub tables' enum columns, shared by both dialects' schemas.

export const HUB_REVENUE_PROVIDERS = [
  "revenuecat",
  "paddle",
  "stripe",
] as const;
export const HUB_STORES = ["app_store", "google_play"] as const;
export const HTTP_STATUS_CLASSES = ["1xx", "2xx", "3xx", "4xx", "5xx"] as const;
export const GSC_AI_SEARCH_TYPES = [
  "web",
  "webMultimodal",
  "discover",
] as const;
export const BING_AI_EXPORT_KINDS = ["pages", "queries", "timeseries"] as const;
export const HUB_INSIGHT_STATUSES = [
  "new",
  "seen",
  "done",
  "dismissed",
  "snoozed",
] as const;
export const HUB_INSIGHT_SEVERITIES = ["info", "good", "warn", "bad"] as const;
export const CRUX_METRICS = ["lcp", "inp", "cls", "fcp", "ttfb"] as const;
export const CRUX_FORM_FACTORS = ["ALL", "PHONE", "DESKTOP"] as const;
export const HUB_ANNOTATION_SEVERITIES = [
  "info",
  "good",
  "warn",
  "bad",
] as const;
// Whose a Sentry issue is: the site's (its frontend), the backend API's,
// or the mobile app's.
export const HUB_SENTRY_SCOPES = ["web", "api", "app"] as const;
export const BOT_ROLES = [
  "training",
  "ai_search",
  "user_fetch",
  "search_engine",
  "undeclared",
] as const;
// What hub_traffic_dims_daily breaks visits down by. referrer is the
// session's entry referring domain ("" for direct), utm_source its entry
// utm_source; both only feed the Traffic screen's Sources and UTM tabs.
export const HUB_TRAFFIC_DIMENSIONS = [
  "country",
  "device",
  "browser",
  "os",
  "referrer",
  "utm_source",
] as const;
