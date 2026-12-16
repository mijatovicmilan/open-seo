import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { getStoresOverview } from "@/serverFunctions/hub-stores";
import type { STORE_RANGE_DAYS } from "@/types/schemas/hub-stores";

// Seenly growth hub, Stores (fork feature, see FORK-CHANGES.md): the Stores
// screen's one query, and what each store calls its numbers.

export type StoreRangeDays = (typeof STORE_RANGE_DAYS)[number];
export type StoresOverview = Awaited<ReturnType<typeof getStoresOverview>>;
export type StoreSummaryData = StoresOverview["stores"][number];
export type StoreSourceRow = StoresOverview["sources"][number];
export type StoreCampaignRow = StoresOverview["campaigns"][number];
export type StoreTerritoryRow = StoresOverview["territories"][number];
export type StoreId = StoreSummaryData["store"];
export type StoreMetricKey =
  | "impressions"
  | "pageViews"
  | "downloads"
  | "redownloads";

export const STORE_LABEL: Record<StoreId, string> = {
  app_store: "App Store",
  google_play: "Google Play",
};

/** One colour per store on every chart. */
export const STORE_COLOR: Record<StoreId, string> = {
  app_store: "var(--o-chart-1)",
  google_play: "var(--o-chart-3)",
};

/** Each store's own words for its funnel; a store without a stage has none. */
export const STORE_STAGES: Record<
  StoreId,
  { key: StoreMetricKey; label: string }[]
> = {
  app_store: [
    { key: "impressions", label: "Impressions" },
    { key: "pageViews", label: "Product page views" },
    { key: "downloads", label: "First-time downloads" },
  ],
  google_play: [
    { key: "pageViews", label: "Store listing visitors" },
    { key: "downloads", label: "Store listing acquisitions" },
  ],
};

/** The store's own conversion: Apple divides downloads by impressions,
 *  Play acquisitions by store listing visitors. Never merged. */
export const CONVERSION: Record<
  StoreId,
  { of: StoreMetricKey; label: string; info: string }
> = {
  app_store: {
    of: "impressions",
    label: "App Store conversion",
    info: "First-time downloads per impression, as App Store Connect counts it. Apple withholds days with fewer than 5 users.",
  },
  google_play: {
    of: "pageViews",
    label: "Play conversion",
    info: "Store listing acquisitions per store listing visitor (Play calls it the listing conversion rate). Not comparable with the App Store's rate.",
  },
};

export function storesOverviewOptions(projectId: string, days: StoreRangeDays) {
  return queryOptions({
    queryKey: ["hubStores", projectId, days] as const,
    queryFn: () => getStoresOverview({ data: { projectId, days } }),
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
  });
}

/** `part` per `whole`, or null when there is no whole. */
export function rate(
  part: number | null | undefined,
  whole: number | null | undefined,
): number | null {
  if (!whole || part == null) return null;
  return part / whole;
}
