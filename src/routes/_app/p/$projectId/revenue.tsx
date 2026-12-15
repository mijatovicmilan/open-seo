import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/client/lib/pageHead";
import { RevenueScreen } from "@/client/features/hub/screens/RevenueScreen";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): the Revenue
// screen. OWNED BY AREA E (add validateSearch here if the screen needs
// URL state).
export const Route = createFileRoute("/_app/p/$projectId/revenue")({
  head: () => pageHead("Revenue"),
  component: RevenueRoute,
});

function RevenueRoute() {
  const { projectId } = Route.useParams();
  return <RevenueScreen projectId={projectId} />;
}
