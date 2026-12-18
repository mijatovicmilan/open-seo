import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/client/lib/pageHead";
import { Experiments } from "@/client/features/growth/Experiments";
export const Route = createFileRoute("/_app/p/$projectId/experiments")({
  head: () => pageHead("Experiments"),
  component: Screen,
});
function Screen() {
  const { projectId } = Route.useParams();
  return <Experiments key={projectId} projectId={projectId} />;
}
