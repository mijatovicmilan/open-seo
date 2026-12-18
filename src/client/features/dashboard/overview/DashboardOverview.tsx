import { useQuery } from "@tanstack/react-query";
import { SiteHealthPanel } from "@/client/features/dashboard/SiteHealthPanel";
import { DashboardSearch } from "@/client/features/dashboard/overview/DashboardSearch";
import {
  DashboardTrendCards,
  useDashboardRank,
} from "@/client/features/dashboard/overview/DashboardTrendCards";
import type { DashboardAuditSummary } from "@/server/features/dashboard/services/DashboardService";
import { getSearchInsights } from "@/serverFunctions/gscHistory";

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
  if (insightsQuery.isPending)
    return (
      <div
        role="status"
        aria-label="Loading search insights"
        className="o-ghost h-36 w-full"
      />
    );
  return (
    <>
      <DashboardSearch
        projectId={projectId}
        status={insightsQuery.data?.status}
        insights={insights}
        loading={insightsQuery.isPending}
      />
      <DashboardTrendCards projectId={projectId} rank={rank} />
      <SiteHealthPanel
        projectId={projectId}
        domain={domain}
        audit={audit}
        error={auditError}
        retrying={auditRetrying}
        onRetry={onAuditRetry}
      />
    </>
  );
}
