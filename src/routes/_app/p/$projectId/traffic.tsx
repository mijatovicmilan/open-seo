import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/client/lib/pageHead";
import { TrafficScreen } from "@/client/features/hub/screens/TrafficScreen";
import { trafficSearchSchema } from "@/types/schemas/hub-traffic";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): the Traffic
// screen. The range lives in the URL (?days=), as on Discovery.
export const Route = createFileRoute("/_app/p/$projectId/traffic")({
  head: () => pageHead("Traffic"),
  validateSearch: trafficSearchSchema,
  component: TrafficRoute,
});

function TrafficRoute() {
  const { projectId } = Route.useParams();
  const { days = 28 } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <TrafficScreen
      projectId={projectId}
      days={days}
      onDays={(next) =>
        void navigate({
          search: next === 28 ? {} : { days: next },
          replace: true,
        })
      }
    />
  );
}
