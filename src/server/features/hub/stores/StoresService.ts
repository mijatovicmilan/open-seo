import { SitePagesRepository } from "../repositories/SitePagesRepository";
import { utcDay, utcDaysBefore } from "../hubDb";
import { campaignPage } from "./campaignPage";
import {
  STORE_METRIC_KEYS,
  type StoreId,
  type StoreMetrics,
} from "./storeRows";
import { StoresRepository } from "./StoresRepository";

// Seenly growth hub, Stores (fork feature, see FORK-CHANGES.md): the Stores
// screen's numbers for a range of days: per store the totals and the daily
// series, then every source and every campaign, campaigns matched to the
// site page they stand for.

type Metrics = StoreMetrics;

const empty = (): Metrics => ({
  impressions: null,
  pageViews: null,
  downloads: null,
  redownloads: null,
});

function add(into: Metrics, row: Metrics): void {
  for (const key of STORE_METRIC_KEYS) {
    const value = row[key];
    if (value !== null) into[key] = (into[key] ?? 0) + value;
  }
}

function bucket<T extends Metrics>(
  map: Map<string, T>,
  id: string,
  create: () => T,
): T {
  const found = map.get(id);
  if (found) return found;
  const made = create();
  map.set(id, made);
  return made;
}

async function getOverview(projectId: string, days: number, now = new Date()) {
  const to = utcDay(now);
  const from = utcDaysBefore(now, days - 1);
  const [rows, pages] = await Promise.all([
    StoresRepository.listRange(projectId, from, to),
    SitePagesRepository.listInSitemap(projectId),
  ]);
  const paths = pages.map((page) => page.path);

  const stores = new Map<
    StoreId,
    { totals: Metrics; days: Map<string, Metrics>; dataThrough: string }
  >();
  const sources = new Map<
    string,
    Metrics & { store: StoreId; sourceType: string; referrer: string }
  >();
  const campaigns = new Map<
    string,
    Metrics & { store: StoreId; campaign: string; path: string | null }
  >();

  for (const row of rows) {
    const store = stores.get(row.store) ?? {
      totals: empty(),
      days: new Map<string, Metrics>(),
      dataThrough: row.date,
    };
    stores.set(row.store, store);
    add(store.totals, row);
    add(bucket(store.days, row.date, empty), row);
    if (row.date > store.dataThrough) store.dataThrough = row.date;

    add(
      bucket(
        sources,
        [row.store, row.sourceType, row.referrer].join("\t"),
        () => ({
          ...empty(),
          store: row.store,
          sourceType: row.sourceType,
          referrer: row.referrer,
        }),
      ),
      row,
    );
    if (row.campaign) {
      add(
        bucket(campaigns, `${row.store}\t${row.campaign}`, () => ({
          ...empty(),
          store: row.store,
          campaign: row.campaign,
          path: campaignPage(row.campaign, paths),
        })),
        row,
      );
    }
  }

  return {
    from,
    to,
    stores: [...stores].map(([store, data]) => ({
      store,
      dataThrough: data.dataThrough,
      totals: data.totals,
      daily: [...data.days].map(([date, metrics]) => ({ date, ...metrics })),
    })),
    sources: [...sources.values()],
    campaigns: [...campaigns.values()],
  };
}

export const StoresService = { getOverview } as const;
