import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { getStoresOverview } from "@/serverFunctions/hub-stores";
import type { STORE_RANGE_DAYS } from "@/types/schemas/hub-stores";

// Seenly growth hub, Stores (fork feature, see FORK-CHANGES.md): the Stores
// screen's one query.

export type StoreRangeDays = (typeof STORE_RANGE_DAYS)[number];
export type StoresOverview = Awaited<ReturnType<typeof getStoresOverview>>;
export type StoreSummaryData = StoresOverview["stores"][number];
export type StoreSourceRow = StoresOverview["sources"][number];
export type StoreCampaignRow = StoresOverview["campaigns"][number];
export type StoreId = StoreSummaryData["store"];

export const STORE_LABEL: Record<StoreId, string> = {
  app_store: "App Store",
  google_play: "Google Play",
};

/** What each store calls its numbers; a store without a metric has none. */
export const STORE_METRICS: Record<
  StoreId,
  {
    key: "impressions" | "pageViews" | "downloads" | "redownloads";
    label: string;
  }[]
> = {
  app_store: [
    { key: "impressions", label: "Impressions" },
    { key: "pageViews", label: "Product page views" },
    { key: "downloads", label: "First-time downloads" },
    { key: "redownloads", label: "Redownloads" },
  ],
  google_play: [
    { key: "pageViews", label: "Store listing visitors" },
    { key: "downloads", label: "Store listing acquisitions" },
  ],
};

export function storesOverviewOptions(projectId: string, days: StoreRangeDays) {
  return queryOptions({
    queryKey: ["hubStores", projectId, days] as const,
    queryFn: () => getStoresOverview({ data: { projectId, days } }),
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
  });
}

/** Downloads per page view, or null when there were no page views. */
export function conversion(
  downloads: number | null,
  pageViews: number | null,
): number | null {
  if (!pageViews || downloads === null) return null;
  return downloads / pageViews;
}
