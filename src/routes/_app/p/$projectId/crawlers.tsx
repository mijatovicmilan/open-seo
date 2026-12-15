import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/client/lib/pageHead";
import { CrawlersScreen } from "@/client/features/hub/screens/CrawlersScreen";
import { crawlersSearchSchema } from "@/types/schemas/hub-crawlers";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): the Crawlers
// screen. The range and the open bot live in the URL.
export const Route = createFileRoute("/_app/p/$projectId/crawlers")({
  head: () => pageHead("Crawlers"),
  validateSearch: crawlersSearchSchema,
  component: CrawlersRoute,
});

function CrawlersRoute() {
  const { projectId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <CrawlersScreen
      projectId={projectId}
      view={{ days: search.days ?? 28, bot: search.bot ?? null }}
      onView={(next) =>
        void navigate({
          search: (prev) => {
            const days = next.days ?? prev.days;
            const bot = "bot" in next ? next.bot : prev.bot;
            return {
              ...(days && days !== 28 ? { days } : {}),
              ...(bot ? { bot } : {}),
            };
          },
          replace: true,
        })
      }
    />
  );
}
