import { useQuery } from "@tanstack/react-query";
import { CompassIcon } from "@phosphor-icons/react";
import { Seg } from "@/client/components/optic";
import { DISCOVERY_RANGES } from "@/types/schemas/hub-discovery";
import { HubScreen } from "../HubScreen";
import { hubSourcesOptions } from "../hubQueries";
import { SourceChips } from "../SourceChips";
import { InboxPanel } from "../discovery/InboxPanel";
import { PageDrawer } from "../discovery/PageDrawer";
import { PagesPanel } from "../discovery/PagesPanel";
import {
  discoveryInboxOptions,
  discoveryPagesOptions,
  type DiscoveryView,
} from "../discovery/discoveryQueries";

// Seenly growth hub: the Discovery screen, the project's Seenly home. The
// inbox first (what needs the owner), then one row per page joined from
// every connected source; a row opens the page's drawer, addressable by
// the URL. HubScreen shows the Connect state until a core connector runs.

function DiscoveryContent({
  projectId,
  view,
  onView,
}: {
  projectId: string;
  view: DiscoveryView;
  onView: (next: Partial<DiscoveryView>) => void;
}) {
  const pages = useQuery(discoveryPagesOptions(projectId, view.days));
  const hub = useQuery(hubSourcesOptions(projectId));
  // The inbox's height is known once it lands, so the pages panel under it
  // waits for it (its rows load meanwhile) instead of being pushed down.
  const inbox = useQuery(discoveryInboxOptions(projectId));
  const inboxSettled = inbox.data !== undefined || inbox.isError;
  // Until the first rows land, draw the columns of the connected sources.
  const live = (ids: string[]) =>
    (hub.data?.sources ?? []).some(
      (source) => ids.includes(source.id) && source.connected,
    );
  const row = pages.data?.pages.find((page) => page.path === view.page);
  return (
    <div className="space-y-4">
      <InboxPanel
        projectId={projectId}
        onOpenPage={(path) => onView({ page: path, change: null })}
        onShowFilter={(filter) => onView({ filter, page: null, change: null })}
      />
      {inboxSettled ? (
        <PagesPanel
          data={pages.data}
          loadingSources={{
            sitemap: true,
            crawlers: live(["cloudflare"]),
            inspection: live(["url_inspection"]),
            bing: live(["bing_index"]),
            search: true,
            ai: live(["gsc_ai"]),
            traffic: live(["posthog_traffic"]),
            stores: live(["app_store", "google_play"]),
          }}
          error={pages.error}
          onRetry={() => void pages.refetch()}
          retrying={pages.isFetching}
          view={view}
          onView={onView}
        />
      ) : null}
      <PageDrawer
        projectId={projectId}
        days={view.days}
        path={view.page}
        change={view.change}
        url={row?.url ?? null}
        onChange={(change) => onView({ change })}
        onClose={() => onView({ page: null, change: null })}
      />
    </div>
  );
}

export function DiscoveryScreen({
  projectId,
  view,
  onView,
}: {
  projectId: string;
  view: DiscoveryView;
  onView: (next: Partial<DiscoveryView>) => void;
}) {
  // The header reads the same (cached) pages query as the table.
  const pages = useQuery(discoveryPagesOptions(projectId, view.days));
  return (
    <HubScreen
      projectId={projectId}
      area="core"
      title="Discovery"
      description="Who comes to each page, from where and why, with what changed."
      icon={CompassIcon}
      freshness={
        pages.isError && !pages.data ? undefined : (
          <SourceChips sources={pages.data?.freshness.sources} />
        )
      }
      actions={
        <Seg
          size="sm"
          label="Range"
          value={view.days}
          onChange={(days) => onView({ days })}
          options={DISCOVERY_RANGES.map((value) => ({
            value,
            label: `${value} days`,
          }))}
        />
      }
    >
      {() => (
        <DiscoveryContent projectId={projectId} view={view} onView={onView} />
      )}
    </HubScreen>
  );
}
