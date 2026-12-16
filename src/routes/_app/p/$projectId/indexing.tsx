import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/client/lib/pageHead";
import { IndexScreen } from "@/client/features/hub/screens/IndexScreen";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): the Index
// screen. OWNED BY AREA B (add validateSearch here if the screen needs
// URL state).
export const Route = createFileRoute("/_app/p/$projectId/indexing")({
  head: () => pageHead("Index"),
  component: IndexRoute,
});

function IndexRoute() {
  const { projectId } = Route.useParams();
  return <IndexScreen projectId={projectId} />;
}
