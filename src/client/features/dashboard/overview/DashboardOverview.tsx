import { useQuery } from "@tanstack/react-query";
import { SiteHealthPanel } from "@/client/features/dashboard/SiteHealthPanel";
import { DashboardLinkActivity } from "@/client/features/dashboard/DashboardLinkActivity";
import { DashboardSearch } from "@/client/features/dashboard/overview/DashboardSearch";
import {
  DashboardTrendCards,
  useDashboardRank,
} from "@/client/features/dashboard/overview/DashboardTrendCards";
import { NeedsAttention } from "@/client/features/dashboard/overview/NeedsAttention";
import { OutreachAnalytics } from "@/client/features/outreach/OutreachAnalytics";
import type { DashboardAuditSummary } from "@/server/features/dashboard/services/DashboardService";
import { getSearchInsights } from "@/serverFunctions/gscHistory";
import { HubOverview } from "@/client/features/hub/overview/HubOverview";

// Fork feature (FORK-CHANGES.md): the dashboard's Overview tab. Seenly's
// overview first (headline numbers, the flow, where visitors come from,
// the inbox, data health), then search numbers and chart, trends, what
// needs attention, links and site health. Everything is read from stored
// data.

export function DashboardOverview({
  projectId,
  domain,
  audit,
  auditError,
  auditRetrying,
  onAuditRetry,
}: {
  projectId: string;
  domain: string | null;
  audit: DashboardAuditSummary | null;
  auditError: unknown;
  auditRetrying: boolean;
  onAuditRetry: () => void;
}) {
  const request = { projectId, range: "28d", compare: "previous" } as const;
  const insightsQuery = useQuery({
    queryKey: ["searchInsights", projectId, request],
    queryFn: () => getSearchInsights({ data: request }),
    staleTime: 60_000,
  });
  const insights = insightsQuery.data?.data ?? null;
  const rank = useDashboardRank(projectId);
  return (
    <div className="flex flex-col gap-(--o-gap)">
      <HubOverview projectId={projectId} />
      <DashboardSearch
        projectId={projectId}
        status={insightsQuery.data?.status}
        insights={insights}
        loading={insightsQuery.isPending}
      />
      <DashboardTrendCards projectId={projectId} rank={rank} />
      <NeedsAttention projectId={projectId} insights={insights} rank={rank} />
      <OutreachAnalytics projectId={projectId} compact />
      {domain ? (
        <DashboardLinkActivity projectId={projectId} domain={domain} />
      ) : null}
      <SiteHealthPanel
        projectId={projectId}
        domain={domain}
        audit={audit}
        error={auditError}
        retrying={auditRetrying}
        onRetry={onAuditRetry}
      />
    </div>
  );
}
