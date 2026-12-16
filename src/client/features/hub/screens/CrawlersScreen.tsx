import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { RobotIcon } from "@phosphor-icons/react";
import { Panel, SectionMessage, Seg } from "@/client/components/optic";
import { InfoTip } from "@/client/features/dashboard/parts";
import { LoadError } from "@/client/features/settings/optic/layout";
import {
  CRAWLER_RANGES,
  type CrawlerGrouping,
  type CrawlerRange,
} from "@/types/schemas/hub-crawlers";
import { HubScreen } from "../HubScreen";
import { hubSourcesOptions } from "../hubQueries";
import { BotsPanel } from "../crawlers/BotsPanel";
import {
  CrawlerBoard,
  GROUPED_TILES,
  type CrawlerTileId,
} from "../crawlers/CrawlerBoard";
import { AiReadsPanel, StatusPanel } from "../crawlers/CrawlerPanels";
import {
  crawlerOverviewOptions,
  crawlerPagesOptions,
} from "../crawlers/crawlerQueries";
import { PagesPanel } from "../crawlers/PagesPanel";
import { useSourceChips } from "../index/SourceChips";
import { FilterChips, useHubFilters } from "../viz/useHubFilters";

// Seenly growth hub: the Crawlers screen, after Cloudflare's AI Crawl
// Control. HubScreen shows the Connect state until Cloudflare is
// connected; then: the KPI board with requests split by kind, operator or
// bot; responses by status class; AI reads against the visits AI sends;
// every bot (a click filters the screen to it); the most crawled pages.

export type CrawlersView = {
  days: CrawlerRange;
  by: CrawlerGrouping;
  f: string | undefined;
};

const GROUPINGS: { value: CrawlerGrouping; label: string }[] = [
  { value: "kind", label: "Kind" },
  { value: "operator", label: "Operator" },
  { value: "bot", label: "Bot" },
];

function CrawlersContent({
  projectId,
  view,
  onView,
}: {
  projectId: string;
  view: CrawlersView;
  onView: (next: Partial<CrawlersView>) => void;
}) {
  const filters = useHubFilters(view.f, (f) => onView({ f }), ["bot"]);
  const bot = filters.get("bot");
  const [tile, setTile] = useState<CrawlerTileId>("requests");
  const overview = useQuery(crawlerOverviewOptions(projectId, view.days, bot));
  const pages = useQuery(crawlerPagesOptions(projectId, view.days, bot));
  const sources = useQuery(hubSourcesOptions(projectId)).data?.sources ?? [];
  const trafficConnected = sources.some(
    (source) => source.id === "posthog_traffic" && source.connected,
  );
  const data = overview.data;
  const chosen = data?.bots.find((entry) => entry.bot === bot);

  const toolbar = (
    <div className="o-hubc-bar">
      <FilterChips
        filters={filters.filters}
        names={{ bot: "Bot" }}
        onRemove={filters.remove}
        onClear={filters.clear}
      />
      <div className="o-hubc-bar-end">
        <span
          className="o-hubc-group"
          data-off={GROUPED_TILES.includes(tile) ? undefined : ""}
        >
          <span className="o-hubc-bar-label">Group by</span>
          <Seg
            size="sm"
            label="Group requests by"
            value={view.by}
            onChange={(by) => onView({ by })}
            options={GROUPINGS}
          />
        </span>
        <Seg
          size="sm"
          label="Range"
          value={view.days}
          onChange={(days) => onView({ days })}
          options={CRAWLER_RANGES.map((value) => ({
            value,
            label: `${value} days`,
          }))}
        />
        <InfoTip label="About the range">
          Cloudflare&apos;s Free plan keeps 31 days of request data, so the
          longest range is 28 days. Days are UTC; today is still filling.
        </InfoTip>
      </div>
    </div>
  );

  if (overview.isError && !data) {
    return (
      <div className="space-y-4">
        {toolbar}
        <Panel>
          <LoadError
            error={overview.error}
            fallback="Crawler data could not be loaded."
            onRetry={() => void overview.refetch()}
            retrying={overview.isFetching}
          />
        </Panel>
      </div>
    );
  }
  if (data && !data.hasData) {
    return (
      <Panel>
        <SectionMessage
          size="page"
          icon={RobotIcon}
          title="No crawler requests yet"
        >
          Cloudflare is connected. The hourly sync fills this in with the 31
          days Cloudflare keeps; Refresh now under Integrations → Sources runs
          it at once.
        </SectionMessage>
      </Panel>
    );
  }
  return (
    <div className="space-y-4">
      {toolbar}
      <CrawlerBoard
        data={data}
        grouping={view.by}
        selected={tile}
        onSelect={setTile}
      />
      <div className="o-viz-grid">
        <StatusPanel data={data} />
        <AiReadsPanel
          data={data}
          projectId={projectId}
          trafficConnected={trafficConnected}
          selectedOperator={chosen?.operator ?? null}
        />
      </div>
      <BotsPanel
        data={data}
        loading={!data}
        selected={bot}
        onSelect={(next) => filters.toggle("bot", next)}
      />
      <PagesPanel
        data={pages.data}
        loading={!pages.data && !pages.isError}
        error={pages.error}
        onRetry={() => void pages.refetch()}
        retrying={pages.isFetching}
        bot={bot}
      />
    </div>
  );
}

export function CrawlersScreen({
  projectId,
  view,
  onView,
}: {
  projectId: string;
  view: CrawlersView;
  onView: (next: Partial<CrawlersView>) => void;
}) {
  const chips = useSourceChips(projectId, "crawlers");
  return (
    <HubScreen
      projectId={projectId}
      area="crawlers"
      title="Crawlers"
      description="Which search engines and AI crawlers read which pages, and what they got back."
      icon={RobotIcon}
      freshness={chips}
    >
      {() => (
        <CrawlersContent projectId={projectId} view={view} onView={onView} />
      )}
    </HubScreen>
  );
}
