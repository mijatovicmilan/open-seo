import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/client/lib/pageHead";
import { Explore } from "@/client/features/growth/Explore";
export const Route = createFileRoute("/_app/p/$projectId/explore")({
  head: () => pageHead("Explore"),
  component: Screen,
});
function Screen() {
  const { projectId } = Route.useParams();
  return <Explore key={projectId} projectId={projectId} />;
}
