import { Ghost } from "@/client/features/dashboard/parts";
import type { HubSource } from "../hubQueries";
import { marksOf } from "../ServiceIcon";
import { KpiBoard, type KpiTile } from "../viz/KpiBoard";
import { fmtDay, fmtPercent } from "../viz/format";
import type { TrendSeries } from "../viz/TrendChart";
import { metricPoints, ratePoints, sumOf } from "./storesModel";
import {
  CONVERSION,
  rate,
  STORE_COLOR,
  STORE_LABEL,
  type StoreId,
  type StoreMetricKey,
  type StoreSummaryData,
  type StoresOverview,
} from "./storesQueries";

// Seenly growth hub, Stores (fork feature, see FORK-CHANGES.md): the top
// of the Stores screen. Downloads and page views add up across the stores
// (stacked by store on the chart); each store's conversion is its own tile,
// because Apple and Play divide by different things.

const previousLabel = (days: number) => `Previous ${days} days`;

function seriesOf(stores: StoreSummaryData[]): TrendSeries[] {
  return stores.map((store) => ({
    key: store.store,
    label: STORE_LABEL[store.store],
    color: STORE_COLOR[store.store],
  }));
}

function countTile(
  overview: StoresOverview,
  stores: StoreSummaryData[],
  days: number,
  tile: { id: StoreMetricKey; label: string; info: string },
): KpiTile {
  const points = metricPoints(overview, stores, tile.id);
  const current = sumOf(stores, (store) => store.totals[tile.id]);
  return {
    id: tile.id,
    label: tile.label,
    value: current,
    info: tile.info,
    delta: {
      current,
      previous: sumOf(stores, (store) => store.previousTotals[tile.id]),
      better: "up",
    },
    trend: {
      points,
      series: seriesOf(stores),
      stacked: stores.length > 1,
      previousLabel: previousLabel(days),
    },
  };
}

// Scaled so a rate's change reads as a relative percentage (2.0% → 2.5%
// is "↑ 25%"), never as a rounded difference of fractions.
const scaled = (value: number | null) =>
  value === null ? null : value * 10_000;

function conversionTile(
  overview: StoresOverview,
  store: StoreSummaryData,
  days: number,
): KpiTile {
  const { of, label, info } = CONVERSION[store.store];
  const current = rate(store.totals.downloads, store.totals[of]);
  const previous = rate(
    store.previousTotals.downloads,
    store.previousTotals[of],
  );
  return {
    id: `conversion-${store.store}`,
    label,
    value: current,
    format: fmtPercent,
    info,
    delta: {
      current: scaled(current),
      previous: scaled(previous),
      better: "up",
    },
    trend: {
      kind: "line",
      points: ratePoints(overview, store, of),
      series: [
        {
          key: store.store,
          label,
          color: STORE_COLOR[store.store],
        },
      ],
      format: fmtPercent,
      previousLabel: previousLabel(days),
    },
  };
}

export function StoresBoard({
  overview,
  sources,
  days,
  connected,
}: {
  /** The connected store sources, for the tiles' marks. */
  sources: HubSource[];
  /** undefined while the first answer loads. */
  overview: StoresOverview | undefined;
  days: number;
  /** The connected stores: the tiles to hold places for while loading. */
  connected: StoreId[];
}) {
  const compareText = `vs prior ${days}d`;
  if (!overview) {
    const labels = [
      "Downloads",
      "Page views",
      ...connected.map((store) => CONVERSION[store].label),
      ...(connected.includes("app_store") ? ["Redownloads"] : []),
    ];
    return (
      <>
        <KpiBoard
          label="Store numbers"
          compareText={compareText}
          tiles={labels.map((label) => ({
            id: label,
            label,
            value: null,
            state: "loading",
          }))}
        >
          <Ghost width={320} height={8} />
        </KpiBoard>
      </>
    );
  }
  const stores = overview.stores;
  const apple = stores.find((store) => store.store === "app_store");
  const tiles: KpiTile[] = [
    countTile(overview, stores, days, {
      id: "downloads",
      label: "Downloads",
      info: "App Store first-time downloads plus Google Play store listing acquisitions. Redownloads and updates are not counted.",
    }),
    countTile(overview, stores, days, {
      id: "pageViews",
      label: "Page views",
      info: "App Store product page views plus Google Play store listing visitors.",
    }),
    ...stores.map((store) => conversionTile(overview, store, days)),
  ];
  if (apple) {
    tiles.push(
      countTile(overview, [apple], days, {
        id: "redownloads",
        label: "Redownloads",
        info: "App Store downloads by people who had the app before. Google Play does not report them.",
      }),
    );
  }
  // Each tile's stores: the two counts add both up, a conversion and
  // redownloads are one store's.
  for (const tile of tiles) {
    const own = stores.find((store) => tile.id === `conversion-${store.store}`);
    const ids =
      tile.id === "redownloads"
        ? ["app_store"]
        : own
          ? [own.store]
          : stores.map((store) => store.store);
    tile.source = marksOf(sources, ...ids);
  }
  const through = stores
    .map((store) => `${STORE_LABEL[store.store]} ${fmtDay(store.dataThrough)}`)
    .join(" · ");
  return (
    <>
      <KpiBoard label="Store numbers" compareText={compareText} tiles={tiles}>
        <p className="o-biz-foot">
          Reported through {through}. Store days arrive a day or two late.
        </p>
      </KpiBoard>
    </>
  );
}
