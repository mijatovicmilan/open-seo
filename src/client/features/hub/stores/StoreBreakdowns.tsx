import { BreakdownCard } from "../viz/BreakdownCard";
import { CountryList } from "../viz/CountryList";
import { Delta } from "../viz/Delta";
import { fmtCount, fmtPercent } from "../viz/format";
import { RankList } from "../viz/RankList";
import { WorldMap } from "../viz/WorldMap";
import { STORE_ICON } from "./StoreFunnels";
import {
  rate,
  STORE_LABEL,
  type StoreCampaignRow,
  type StoreId,
  type StoreSourceRow,
  type StoresOverview,
} from "./storesQueries";

// Seenly growth hub, Stores (fork feature, see FORK-CHANGES.md): where
// store visitors came from (each store's sources and the site's campaigns,
// a campaign joined to the site page whose slug it carries) and where they
// live (territories per store, and both on a map).

type Row = StoreSourceRow | StoreCampaignRow;

function StoreMark({ store }: { store: StoreId }) {
  const Icon = STORE_ICON[store];
  return <Icon aria-label={STORE_LABEL[store]} />;
}

/** "48 views → 6.2%": the row's page views, and downloads per view. No
 *  rate above 100%: App Store search downloads often skip the page. */
function viewsAndRate(row: Row) {
  if (row.pageViews === null) return undefined;
  const raw = rate(row.downloads, row.pageViews);
  const conversion = raw !== null && raw <= 1 ? raw : null;
  return (
    <span title="Page views, and downloads per page view">
      <span className="o-biz-views">{fmtCount(row.pageViews)} views</span>
      {conversion === null ? null : ` → ${fmtPercent(conversion)}`}
    </span>
  );
}

export function SourcesCard({
  overview,
}: {
  overview: StoresOverview | undefined;
}) {
  const loading = !overview;
  // The App Store's report left out every referrer and campaign: say so
  // rather than show bare source types or an empty campaign tab.
  const unnamedNote = overview?.stores.some(
    (store) => store.store === "app_store" && !store.named,
  )
    ? "Apple sent no referring apps, sites or campaigns for these days: it leaves them out while an app has few downloads."
    : null;
  const sources = (overview?.sources ?? []).map((row) => ({
    key: `${row.store}|${row.sourceType}|${row.referrer}`,
    label: [row.sourceType || "Unknown", row.referrer]
      .filter(Boolean)
      .join(" · "),
    icon: <StoreMark store={row.store} />,
    value: row.downloads ?? 0,
    sub: viewsAndRate(row),
  }));
  const campaigns = (overview?.campaigns ?? []).map((row) => ({
    key: `${row.store}|${row.campaign}`,
    label: row.path ? `${row.campaign} → ${row.path}` : row.campaign,
    icon: <StoreMark store={row.store} />,
    value: row.downloads ?? 0,
    sub: viewsAndRate(row),
  }));
  return (
    <BreakdownCard
      title="Sources"
      tabs={[
        {
          id: "sources",
          label: "Sources",
          content: (
            <>
              <RankList
                title="All store sources"
                labelHead="Source"
                valueHead="Downloads"
                rows={sources}
                loading={loading}
                empty="No store sources in this range."
              />
              {unnamedNote && sources.length > 0 ? (
                <p className="o-viz-rank-empty">{unnamedNote}</p>
              ) : null}
            </>
          ),
        },
        {
          id: "campaigns",
          label: "Campaigns",
          content: (
            <RankList
              title="All campaigns"
              labelHead="Campaign → site page"
              valueHead="Downloads"
              rows={campaigns}
              loading={loading}
              empty={
                unnamedNote ??
                "No campaign traffic yet. Tag store links with the page's slug: ct= on the App Store, utm_campaign= on Google Play."
              }
            />
          ),
        },
      ]}
    />
  );
}

export function TerritoriesCard({
  overview,
}: {
  overview: StoresOverview | undefined;
}) {
  const loading = !overview;
  const rows = overview?.territories ?? [];
  const stores = (["app_store", "google_play"] as const).filter((store) =>
    rows.some((row) => row.store === store),
  );
  const empty =
    "No territories yet: they arrive with the stores' next daily reports.";
  const listOf = (store: StoreId) =>
    rows
      .filter((row) => row.store === store)
      .map((row) => ({
        code: row.code,
        value: row.downloads ?? 0,
        sub: (
          <Delta
            delta={{
              current: row.downloads,
              previous: row.previousDownloads,
              better: "up",
            }}
          />
        ),
      }));
  // Both stores' downloads per country on the map.
  const byCode = new Map<string, number>();
  for (const row of rows) {
    if (!row.code) continue;
    byCode.set(row.code, (byCode.get(row.code) ?? 0) + (row.downloads ?? 0));
  }
  const tabs =
    stores.length === 0
      ? [
          {
            id: "list",
            label: "Downloads",
            content: (
              <CountryList
                rows={[]}
                valueHead="Downloads"
                loading={loading}
                empty={empty}
              />
            ),
          },
        ]
      : [
          ...stores.map((store) => ({
            id: store,
            label: STORE_LABEL[store],
            content: (
              <CountryList
                title={`${STORE_LABEL[store]} territories`}
                labelHead="Territory"
                valueHead="Downloads"
                rows={listOf(store)}
              />
            ),
          })),
          {
            id: "map",
            label: "Map",
            content: (
              <WorldMap
                rows={[...byCode].map(([code, value]) => ({ code, value }))}
                valueLabel="Downloads"
              />
            ),
          },
        ];
  return <BreakdownCard title="Territories" tabs={tabs} />;
}
