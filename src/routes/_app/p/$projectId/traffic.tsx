import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/client/lib/pageHead";
import { TrafficScreen } from "@/client/features/hub/screens/TrafficScreen";
import { hubFilterParam } from "@/client/features/hub/viz/useHubFilters";
import { trafficSearchSchema } from "@/types/schemas/hub-traffic";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): the Traffic
// screen. The range (?days=) and the filters (?f=) live in the URL.
export const Route = createFileRoute("/_app/p/$projectId/traffic")({
  head: () => pageHead("Acquisition"),
  validateSearch: trafficSearchSchema.extend({ f: hubFilterParam }),
  component: TrafficRoute,
});

function TrafficRoute() {
  const { projectId } = Route.useParams();
  const { days = 28, f } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <TrafficScreen
      projectId={projectId}
      days={days}
      onDays={(next) =>
        void navigate({
          search: (prev) => ({ ...prev, days: next === 28 ? undefined : next }),
          replace: true,
        })
      }
      f={f}
      onFilters={(next) =>
        void navigate({ search: (prev) => ({ ...prev, f: next }) })
      }
    />
  );
}
