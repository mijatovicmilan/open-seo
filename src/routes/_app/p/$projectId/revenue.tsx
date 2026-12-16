import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/client/lib/pageHead";
import { RevenueScreen } from "@/client/features/hub/screens/RevenueScreen";
import { hubRevenueSearchSchema } from "@/types/schemas/hub-revenue";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): the Revenue
// screen. The range lives in the URL (?days=), as on Flow and Discovery.
export const Route = createFileRoute("/_app/p/$projectId/revenue")({
  head: () => pageHead("Revenue"),
  validateSearch: hubRevenueSearchSchema,
  component: RevenueRoute,
});

function RevenueRoute() {
  const { projectId } = Route.useParams();
  const { days = 28 } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <RevenueScreen
      projectId={projectId}
      days={days}
      onDays={(next) =>
        void navigate({
          search: next === 28 ? {} : { days: next },
          replace: true,
        })
      }
    />
  );
}
