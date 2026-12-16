import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/client/lib/pageHead";
import { CrawlersScreen } from "@/client/features/hub/screens/CrawlersScreen";
import { hubFilterParam } from "@/client/features/hub/viz/useHubFilters";
import { crawlersSearchSchema } from "@/types/schemas/hub-crawlers";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): the Crawlers
// screen. The range, the chart's grouping and the bot filter (`f`) live in
// the URL.
export const Route = createFileRoute("/_app/p/$projectId/crawlers")({
  head: () => pageHead("Crawlers"),
  validateSearch: crawlersSearchSchema.extend({ f: hubFilterParam }),
  component: CrawlersRoute,
});

function CrawlersRoute() {
  const { projectId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <CrawlersScreen
      projectId={projectId}
      view={{ days: search.days ?? 28, by: search.by ?? "kind", f: search.f }}
      onView={(next) =>
        void navigate({
          search: (prev) => {
            const days = next.days ?? prev.days;
            const by = next.by ?? prev.by;
            const f = "f" in next ? next.f : prev.f;
            return {
              ...(days && days !== 28 ? { days } : {}),
              ...(by && by !== "kind" ? { by } : {}),
              ...(f ? { f } : {}),
            };
          },
          // A filter is a step Back can undo; the range and grouping are not.
          replace: !("f" in next),
        })
      }
    />
  );
}
