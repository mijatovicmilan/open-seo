import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/client/lib/pageHead";
import { CrawlersScreen } from "@/client/features/hub/screens/CrawlersScreen";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): the Crawlers
// screen. OWNED BY AREA A (add validateSearch here if the screen needs
// URL state).
export const Route = createFileRoute("/_app/p/$projectId/crawlers")({
  head: () => pageHead("Crawlers"),
  component: CrawlersRoute,
});

function CrawlersRoute() {
  const { projectId } = Route.useParams();
  return <CrawlersScreen projectId={projectId} />;
}
