import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { PageHead, PageFrame, btnClass } from "@/client/components/optic";
import { getDashboardOverview } from "@/serverFunctions/dashboard";
import { projectsQueryOptions } from "../projects/projectQueries";
import { DashboardOverview } from "../dashboard/overview/DashboardOverview";
import { ToolGroups } from "./Explore";

export function Seo({ projectId }: { projectId: string }) {
  const project = useQuery(projectsQueryOptions()).data?.find(
    (p) => p.id === projectId,
  );
  const overview = useQuery({
    queryKey: ["dashboardOverview", projectId],
    queryFn: () => getDashboardOverview({ data: { projectId } }),
  });
  return (
    <div className="o-area-dashboard">
      <PageFrame
        head={
          <PageHead
            title="SEO & AI"
            description="Find queries, monitor visibility and check site health."
            actions={
              <div className="o-growth-actions">
                {(["keywords", "backlinks"] as const).map((tab) => (
                  <Link
                    key={tab}
                    className={btnClass("secondary", "sm")}
                    to="/p/$projectId"
                    params={{ projectId }}
                    search={{ tab }}
                  >
                    {tab === "keywords" ? "Keywords" : "Backlinks"}
                  </Link>
                ))}
              </div>
            }
          />
        }
      >
        <ToolGroups projectId={projectId} seo />
        {project && !overview.isPending ? (
          <DashboardOverview
            projectId={projectId}
            domain={project.domain}
            audit={overview.data?.audit ?? null}
            auditError={overview.error}
            auditRetrying={overview.isFetching}
            onAuditRetry={() => void overview.refetch()}
          />
        ) : null}
      </PageFrame>
    </div>
  );
}
