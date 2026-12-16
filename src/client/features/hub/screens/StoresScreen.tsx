import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { StorefrontIcon } from "@phosphor-icons/react";
import { Panel, Seg } from "@/client/components/optic";
import { LoadError } from "@/client/features/settings/optic/layout";
import { HUB_STORES } from "@/shared/hubEnums";
import type { HubSource } from "../hubQueries";
import { HubScreen } from "../HubScreen";
import { StorePanel } from "../stores/StorePanel";
import { CampaignsTable, SourcesTable } from "../stores/StoreTables";
import {
  storesOverviewOptions,
  type StoreRangeDays,
} from "../stores/storesQueries";

// Seenly growth hub: the Stores screen. Per connected store its totals and
// daily page views and downloads, then sources and campaigns across both
// stores; a campaign carries a site page's slug, so it joins back to the
// page that sent the visitor.

const RANGES: { value: StoreRangeDays; label: string }[] = [
  { value: 7, label: "7 days" },
  { value: 28, label: "28 days" },
  { value: 90, label: "90 days" },
];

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

  const stores = HUB_STORES.flatMap((store) => {
    const source = connected.find((entry) => entry.id === store);
    return source ? [{ store, source }] : [];
  });
  // No store's sync ever brought a day: the tables are empty, and say so
  // at once.
  const nothingStored = stores.every(({ source }) => !source.dataThrough);
  const range = (
    <Seg
      label="Range"
      size="sm"
      options={RANGES}
      value={days}
      onChange={setDays}
    />
  );
  return (
    <>
      {stores.map(({ store, source }, index) => (
        <StorePanel
          key={store}
          store={store}
          source={source}
          overview={overview}
          headActions={index === 0 ? range : undefined}
        />
      ))}
      <CampaignsTable rows={nothingStored ? [] : overview?.campaigns} />
      <SourcesTable rows={nothingStored ? [] : overview?.sources} />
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
