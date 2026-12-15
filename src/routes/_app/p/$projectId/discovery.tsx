import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/client/lib/pageHead";
import { DiscoveryScreen } from "@/client/features/hub/screens/DiscoveryScreen";
import { discoverySearchSchema } from "@/types/schemas/hub-discovery";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): the Discovery
// screen. The range, filter, search and the open page (with the change it
// reads) live in the URL, so a page's drawer can be linked to.
export const Route = createFileRoute("/_app/p/$projectId/discovery")({
  head: () => pageHead("Discovery"),
  validateSearch: discoverySearchSchema,
  component: DiscoveryRoute,
});

function DiscoveryRoute() {
  const { projectId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const view = {
    days: search.days ?? 28,
    filter: search.filter ?? "all",
    q: search.q ?? "",
    page: search.page ?? null,
    change: search.change ?? null,
  } as const;
  return (
    <DiscoveryScreen
      projectId={projectId}
      view={view}
      onView={(next) => {
        const merged = { ...view, ...next };
        void navigate({
          search: {
            ...(merged.days !== 28 ? { days: merged.days } : {}),
            ...(merged.filter !== "all" ? { filter: merged.filter } : {}),
            ...(merged.q ? { q: merged.q } : {}),
            ...(merged.page ? { page: merged.page } : {}),
            ...(merged.page && merged.change ? { change: merged.change } : {}),
          },
          replace: true,
        });
      }}
    />
  );
}
