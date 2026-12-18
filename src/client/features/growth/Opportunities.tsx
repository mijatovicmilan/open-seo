import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { PageFrame, PageHead } from "@/client/components/optic";
import { getSearchInsights } from "@/serverFunctions/gscHistory";
import { NeedsAttention } from "../dashboard/overview/NeedsAttention";
import { useDashboardRank } from "../dashboard/overview/DashboardTrendCards";
import { InboxPanel } from "../hub/discovery/InboxPanel";
import { Briefing } from "./Briefing";

export function Opportunities({ projectId }: { projectId: string }) {
  const navigate = useNavigate();
  const rank = useDashboardRank(projectId);
  const request = { projectId, range: "28d", compare: "previous" } as const;
  const insights = useQuery({
    queryKey: ["searchInsights", projectId, request],
    queryFn: () => getSearchInsights({ data: request }),
    staleTime: 60_000,
  });
  return (
    <PageFrame
      head={
        <PageHead
          title="Opportunities"
          description="Review changes, investigate the evidence and decide what to work on next."
        />
      }
    >
      <Briefing projectId={projectId}>
        <InboxPanel
          projectId={projectId}
          onOpenPage={(page) =>
            void navigate({
              to: "/p/$projectId/discovery",
              params: { projectId },
              search: { page },
            })
          }
          onShowFilter={(filter) =>
            void navigate({
              to: "/p/$projectId/discovery",
              params: { projectId },
              search: { filter },
            })
          }
        />
        {insights.data?.data || rank.config ? (
          <NeedsAttention
            projectId={projectId}
            insights={insights.data?.data ?? null}
            rank={rank}
          />
        ) : null}
      </Briefing>
    </PageFrame>
  );
}
