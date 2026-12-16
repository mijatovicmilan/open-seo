import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { StorefrontIcon } from "@phosphor-icons/react";
import { Panel, Seg } from "@/client/components/optic";
import { LoadError } from "@/client/features/settings/optic/layout";
import { HUB_STORES } from "@/shared/hubEnums";
import type { HubSource } from "../hubQueries";
import { HubScreen } from "../HubScreen";
import { SourcesCard, TerritoriesCard } from "../stores/StoreBreakdowns";
import { StoreFunnels } from "../stores/StoreFunnels";
import { StoresBoard } from "../stores/StoresBoard";
import {
  storesOverviewOptions,
  type StoreRangeDays,
} from "../stores/storesQueries";
import { SourceState } from "../viz/SourceState";

// Seenly growth hub: the Stores screen. The stores' downloads, page views
// and each store's own conversion over the range, a funnel per store, then
// sources and campaigns (a campaign carries a site page's slug, so it joins
// back to the page that sent the visitor) and territories. Until any store
// has reported a day, one message says what each store is waiting for.

const RANGES: { value: StoreRangeDays; label: string }[] = [
  { value: 7, label: "7 days" },
  { value: 28, label: "28 days" },
  { value: 90, label: "90 days" },
];

function Waiting({
  projectId,
  stores,
  days,
}: {
  projectId: string;
  stores: HubSource[];
  /** Set when a store has reported before, just not in this range. */
  days: number | null;
}) {
  const failing = stores.find((store) => store.lastRun?.status === "error");
  return (
    <Panel>
      <SourceState
        kind={failing ? "stale" : "tooLittleData"}
        source={failing?.label ?? "The stores"}
        title={
          failing
            ? `${failing.label} could not be read`
            : days
              ? `No store numbers in the last ${days} days`
              : "Waiting for the first store reports"
        }
        action={{
          label: "Open Sources",
          href: `/p/${projectId}/settings/integrations#sources`,
        }}
      >
        {/* SourceState wraps its text in a <p>: a list there must be
            phrasing content, so spans with list roles. */}
        <span className="o-biz-waiting" role="list">
          {stores.map((store) => (
            <span key={store.id} role="listitem">
              <b>{store.label}</b>
              <span>
                {store.lastRun?.message ??
                  `Not read yet · ${store.cadence.toLowerCase()}`}
              </span>
            </span>
          ))}
        </span>
      </SourceState>
    </Panel>
  );
}

function StoresBody({
  projectId,
  connected,
}: {
  projectId: string;
  connected: HubSource[];
}) {
  const [days, setDays] = useState<StoreRangeDays>(28);
  const query = useQuery(storesOverviewOptions(projectId, days));
  const overview = query.data;
  const stores = HUB_STORES.flatMap((store) => {
    const source = connected.find((entry) => entry.id === store);
    return source ? [source] : [];
  });

  if (query.isError && !overview) {
    return (
      <Panel>
        <LoadError
          error={query.error}
          fallback="Store numbers could not be loaded."
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      </Panel>
    );
  }
  // No store's sync ever brought a day: say so at once, without waiting
  // for numbers that won't come.
  const neverReported = stores.every((store) => !store.dataThrough);
  const range = (
    <div className="o-biz-bar">
      <Seg
        label="Period"
        size="sm"
        options={RANGES}
        value={days}
        onChange={setDays}
      />
    </div>
  );
  if (neverReported || overview?.stores.length === 0) {
    return (
      <>
        {neverReported ? null : range}
        <Waiting
          projectId={projectId}
          stores={stores}
          days={neverReported ? null : days}
        />
      </>
    );
  }
  return (
    <>
      {range}
      <StoresBoard
        overview={overview}
        sources={stores}
        days={days}
        connected={HUB_STORES.filter((store) =>
          stores.some((source) => source.id === store),
        )}
      />
      <StoreFunnels stores={overview?.stores} connected={stores.length} />
      <div className="o-viz-grid">
        <SourcesCard overview={overview} />
        <TerritoriesCard overview={overview} />
      </div>
    </>
  );
}

export function StoresScreen({ projectId }: { projectId: string }) {
  return (
    <HubScreen
      projectId={projectId}
      area="stores"
      title="Stores"
      description="App Store and Google Play visits and downloads by source and campaign."
      icon={StorefrontIcon}
      connectText="Connect the App Store for your iPhone app or Google Play for your Android app."
    >
      {(connected) => (
        <StoresBody projectId={projectId} connected={connected} />
      )}
    </HubScreen>
  );
}
