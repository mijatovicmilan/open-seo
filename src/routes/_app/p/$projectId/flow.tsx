import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/client/lib/pageHead";
import { FlowScreen } from "@/client/features/hub/screens/FlowScreen";
import { flowSearchSchema } from "@/types/schemas/hub-flow";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): the Flow screen.
// The range, the channel and the open step live in the URL.
export const Route = createFileRoute("/_app/p/$projectId/flow")({
  head: () => pageHead("Funnels"),
  validateSearch: flowSearchSchema,
  component: FlowRoute,
});

function FlowRoute() {
  const { projectId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const view = {
    days: search.days ?? 28,
    channel: search.channel ?? "all",
    step: search.step ?? null,
  } as const;
  return (
    <FlowScreen
      projectId={projectId}
      view={view}
      onView={(next) => {
        const merged = { ...view, ...next };
        void navigate({
          search: {
            ...(merged.days !== 28 ? { days: merged.days } : {}),
            ...(merged.channel !== "all" ? { channel: merged.channel } : {}),
            ...(merged.step ? { step: merged.step } : {}),
          },
          // Opening a stage's drawer is a history entry, so Back closes
          // it; closing it, the range and the channel switch replace.
          replace: !merged.step || merged.step === view.step,
        });
      }}
    />
  );
}
