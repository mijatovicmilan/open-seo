import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/client/lib/pageHead";
import { Sources } from "@/client/features/growth/Sources";
export const Route = createFileRoute("/_app/p/$projectId/sources")({
  head: () => pageHead("Data sources"),
  component: Screen,
});
function Screen() {
  const { projectId } = Route.useParams();
  return <Sources key={projectId} projectId={projectId} />;
}
