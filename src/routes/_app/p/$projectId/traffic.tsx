import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/client/lib/pageHead";
import { TrafficScreen } from "@/client/features/hub/screens/TrafficScreen";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): the Traffic
// screen. OWNED BY AREA C (add validateSearch here if the screen needs
// URL state).
export const Route = createFileRoute("/_app/p/$projectId/traffic")({
  head: () => pageHead("Traffic"),
  component: TrafficRoute,
});

function TrafficRoute() {
  const { projectId } = Route.useParams();
  return <TrafficScreen projectId={projectId} />;
}
