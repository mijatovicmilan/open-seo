import { useRef } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { pageHead } from "@/client/lib/pageHead";
import { DiscoveryScreen } from "@/client/features/hub/screens/DiscoveryScreen";
import { discoverySearchSchema } from "@/types/schemas/hub-discovery";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): the Discovery
// screen. The range, filter, search and the open page (with the change it
// reads) live in the URL, so a page's drawer can be linked to. Opening a
// page's drawer is a step Back undoes; everything else replaces.
export const Route = createFileRoute("/_app/p/$projectId/discovery")({
  head: () => pageHead("Discovery"),
  validateSearch: discoverySearchSchema,
  component: DiscoveryRoute,
});

function DiscoveryRoute() {
  const { projectId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const router = useRouter();
  // This screen pushed the open drawer's entry, so closing it goes back
  // to the entry under it instead of adding one.
  const pushed = useRef(false);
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
        const opening = !view.page && Boolean(merged.page);
        const closing = Boolean(view.page) && !merged.page;
        const onlyClosing =
          closing &&
          merged.days === view.days &&
          merged.filter === view.filter &&
          merged.q === view.q;
        if (onlyClosing && pushed.current) {
          pushed.current = false;
          router.history.back();
          return;
        }
        if (opening || closing) pushed.current = opening;
        void navigate({
          search: {
            ...(merged.days !== 28 ? { days: merged.days } : {}),
            ...(merged.filter !== "all" ? { filter: merged.filter } : {}),
            ...(merged.q ? { q: merged.q } : {}),
            ...(merged.page ? { page: merged.page } : {}),
            ...(merged.page && merged.change ? { change: merged.change } : {}),
          },
          replace: !opening,
        });
      }}
    />
  );
}
