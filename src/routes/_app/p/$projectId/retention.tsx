import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/client/lib/pageHead";
import { Retention } from "@/client/features/growth/Retention";
export const Route = createFileRoute("/_app/p/$projectId/retention")({
  head: () => pageHead("Retention"),
  component: Screen,
});
function Screen() {
  const { projectId } = Route.useParams();
  return <Retention key={projectId} projectId={projectId} />;
}
