import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { btnClass, PageFrame, PageHead } from "@/client/components/optic";
import { flowOptions } from "../hub/flow/flowQueries";
import { hubSourcesOptions } from "../hub/hubQueries";
import { newErrorsOptions } from "../hub/overview/overviewQueries";
import { DataHealthPanel } from "../hub/overview/DataHealthPanel";
import {
  checklist,
  sourceHealth,
  sourceRowCount,
} from "../hub/overview/overviewHealth";
import { ProductData } from "./ProductData";

export function Sources({ projectId }: { projectId: string }) {
  const flowQuery = useQuery(flowOptions(projectId, 28));
  const sourcesQuery = useQuery(hubSourcesOptions(projectId));
  const errors = useQuery(newErrorsOptions(projectId)).data;
  const flow = flowQuery.data?.ok ? flowQuery.data.value : null;
  const sources = sourcesQuery.data?.sources;
  return (
    <div className="o-area-dashboard">
      <PageFrame
        head={
          <PageHead
            title="Data sources"
            description="Check coverage, fix connections and refresh reports."
            actions={
              <Link
                className={btnClass("secondary", "sm")}
                to="/p/$projectId/settings/integrations"
                params={{ projectId }}
              >
                Integrations
              </Link>
            }
          />
        }
      >
        <ProductData projectId={projectId} />
        <DataHealthPanel
          projectId={projectId}
          checklist={flow && sources ? checklist(flow, sources) : null}
          sources={
            sources && !flowQuery.isPending ? sourceHealth(sources, flow) : null
          }
          ghostRows={sources ? sourceRowCount(sources) : undefined}
          newErrors={
            errors
              ? errors.web.current + errors.api.current + errors.app.current
              : null
          }
          error={sourcesQuery.error ?? flowQuery.error}
          onRetry={() => {
            void sourcesQuery.refetch();
            void flowQuery.refetch();
          }}
          retrying={sourcesQuery.isFetching || flowQuery.isFetching}
        />
      </PageFrame>
    </div>
  );
}
