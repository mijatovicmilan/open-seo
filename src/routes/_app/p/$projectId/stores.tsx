import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/client/lib/pageHead";
import { StoresScreen } from "@/client/features/hub/screens/StoresScreen";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): the Stores
// screen. OWNED BY AREA D (add validateSearch here if the screen needs
// URL state).
export const Route = createFileRoute("/_app/p/$projectId/stores")({
  head: () => pageHead("Stores"),
  component: StoresRoute,
});

function StoresRoute() {
  const { projectId } = Route.useParams();
  return <StoresScreen projectId={projectId} />;
}
