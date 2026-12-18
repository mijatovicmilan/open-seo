import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/client/lib/pageHead";
import { Opportunities } from "@/client/features/growth/Opportunities";
export const Route = createFileRoute("/_app/p/$projectId/opportunities")({
  head: () => pageHead("Opportunities"),
  component: Screen,
});
function Screen() {
  const { projectId } = Route.useParams();
  return <Opportunities key={projectId} projectId={projectId} />;
}
