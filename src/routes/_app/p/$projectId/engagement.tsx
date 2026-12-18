import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/client/lib/pageHead";
import { Engagement } from "@/client/features/growth/Engagement";
export const Route = createFileRoute("/_app/p/$projectId/engagement")({
  head: () => pageHead("Engagement"),
  component: Screen,
});
function Screen() {
  const { projectId } = Route.useParams();
  return <Engagement key={projectId} projectId={projectId} />;
}
