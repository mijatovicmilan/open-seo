import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/client/lib/pageHead";
import { Seo } from "@/client/features/growth/Seo";
export const Route = createFileRoute("/_app/p/$projectId/seo")({
  head: () => pageHead("SEO & AI"),
  component: Screen,
});
function Screen() {
  const { projectId } = Route.useParams();
  return <Seo key={projectId} projectId={projectId} />;
}
