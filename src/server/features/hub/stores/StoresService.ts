import { SitePagesRepository } from "../repositories/SitePagesRepository";
import { addDays, utcDay, utcDaysBefore } from "../hubDb";
import { campaignPage } from "./campaignPage";
import {
  STORE_METRIC_KEYS,
  type StoreId,
  type StoreMetrics,
} from "./storeRows";
import { StoresRepository } from "./StoresRepository";

// Seenly growth hub, Stores (fork feature, see FORK-CHANGES.md): the Stores
// screen's numbers for a range of days: per store the totals and the daily
// series, each also for the span of days before; every source and every
// campaign, campaigns matched to the site page they stand for; and per
// store each territory's page views and downloads.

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

type StoreData = {
  totals: Metrics;
  days: Map<string, Metrics>;
  previousTotals: Metrics;
  previousDays: Map<string, Metrics>;
  dataThrough: string;
  /** Some row in the range names a referrer or campaign. */
  named: boolean;
};

const daily = (map: Map<string, Metrics>) =>
  [...map].map(([date, metrics]) => ({ date, ...metrics }));

async function getOverview(projectId: string, days: number, now = new Date()) {
  const to = utcDay(now);
  const from = utcDaysBefore(now, days - 1);
  const previousFrom = addDays(from, -days);
  const [rows, pages, territories] = await Promise.all([
    StoresRepository.listRange(projectId, previousFrom, to),
    SitePagesRepository.listInSitemap(projectId),
    StoresRepository.sumTerritories(projectId, previousFrom, from, to),
  ]);
  const paths = pages.map((page) => page.path);

  const stores = new Map<StoreId, StoreData>();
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
      previousTotals: empty(),
      previousDays: new Map<string, Metrics>(),
      dataThrough: row.date,
      named: false,
    };
    stores.set(row.store, store);
    if (row.date > store.dataThrough) store.dataThrough = row.date;
    if (row.date < from) {
      add(store.previousTotals, row);
      add(bucket(store.previousDays, row.date, empty), row);
      continue;
    }
    add(store.totals, row);
    add(bucket(store.days, row.date, empty), row);
    if (row.referrer || row.campaign) store.named = true;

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
    previousFrom,
    stores: [...stores].map(([store, data]) => ({
      store,
      dataThrough: data.dataThrough,
      named: data.named,
      totals: data.totals,
      previousTotals: data.previousTotals,
      daily: daily(data.days),
      previousDaily: daily(data.previousDays),
    })),
    sources: [...sources.values()],
    campaigns: [...campaigns.values()],
    territories: territories.filter(
      (row) => row.downloads !== null || row.pageViews !== null,
    ),
  };
}

export const StoresService = { getOverview } as const;
