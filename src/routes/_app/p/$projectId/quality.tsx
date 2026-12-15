import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/client/lib/pageHead";
import { QualityScreen } from "@/client/features/hub/screens/QualityScreen";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): the Quality
// screen. OWNED BY AREA F (add validateSearch here if the screen needs
// URL state).
export const Route = createFileRoute("/_app/p/$projectId/quality")({
  head: () => pageHead("Quality"),
  component: QualityRoute,
});

function QualityRoute() {
  const { projectId } = Route.useParams();
  return <QualityScreen projectId={projectId} />;
}
