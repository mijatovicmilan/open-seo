import { useQuery } from "@tanstack/react-query";
import { RobotIcon } from "@phosphor-icons/react";
import type { CrawlerRange } from "@/types/schemas/hub-crawlers";
import { HubScreen } from "../HubScreen";
import { BotsPanel } from "../crawlers/BotsPanel";
import { CrawlerSummary } from "../crawlers/CrawlerSummary";
import { PagesPanel } from "../crawlers/PagesPanel";
import {
  crawlerOverviewOptions,
  crawlerPagesOptions,
} from "../crawlers/crawlerQueries";

// Seenly growth hub: the Crawlers screen. HubScreen shows the Connect state
// until Cloudflare is connected; then: the summary and chart, every bot by
// operator and role, and the paths they read.

export type CrawlersView = { days: CrawlerRange; bot: string | null };

function CrawlersContent({
  projectId,
  view,
  onView,
}: {
  projectId: string;
  view: CrawlersView;
  onView: (next: Partial<CrawlersView>) => void;
}) {
  const overview = useQuery(crawlerOverviewOptions(projectId, view.days));
  const pages = useQuery(crawlerPagesOptions(projectId, view.days, view.bot));
  const hasData = overview.data?.hasData ?? true;
  return (
    <div className="space-y-4">
      <CrawlerSummary
        data={overview.data}
        error={overview.error}
        onRetry={() => void overview.refetch()}
        retrying={overview.isFetching}
        days={view.days}
        onDays={(days) => onView({ days })}
      />
      <BotsPanel
        data={overview.data}
        loading={!overview.data && !overview.isError}
        selected={view.bot}
        onSelect={(bot) => onView({ bot })}
      />
      {hasData ? (
        <PagesPanel
          data={pages.data}
          loading={!pages.data && !pages.isError}
          error={pages.error}
          onRetry={() => void pages.refetch()}
          retrying={pages.isFetching}
          bot={view.bot}
          onClearBot={() => onView({ bot: null })}
        />
      ) : null}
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
  return (
    <HubScreen
      projectId={projectId}
      area="crawlers"
      title="Crawlers"
      description="Which search engines and AI crawlers read which pages, and what they got back."
      icon={RobotIcon}
    >
      {() => (
        <CrawlersContent projectId={projectId} view={view} onView={onView} />
      )}
    </HubScreen>
  );
}
