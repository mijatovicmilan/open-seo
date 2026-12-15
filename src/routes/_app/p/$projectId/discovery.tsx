import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/client/lib/pageHead";
import { DiscoveryScreen } from "@/client/features/hub/screens/DiscoveryScreen";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): the Discovery
// screen. OWNED BY DISCOVERY (add validateSearch here if the screen needs
// URL state).
export const Route = createFileRoute("/_app/p/$projectId/discovery")({
  head: () => pageHead("Discovery"),
  component: DiscoveryRoute,
});

function DiscoveryRoute() {
  const { projectId } = Route.useParams();
  return <DiscoveryScreen projectId={projectId} />;
}
