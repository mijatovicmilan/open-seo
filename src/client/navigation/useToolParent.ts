import { useMatchRoute } from "@tanstack/react-router";
import { getProjectTools } from "./items";

export function useToolParent(projectId: string | null, revenue = false) {
  const matchRoute = useMatchRoute();
  const toolGroup = projectId
    ? getProjectTools(projectId).find((group) =>
        group.items.some(
          (item) =>
            !(revenue && item.to === "/p/$projectId/revenue") &&
            matchRoute({ to: item.to, params: item.params, fuzzy: true }),
        ),
      )
    : null;
  return toolGroup
    ? ["Search", "AI visibility", "Site health"].includes(toolGroup.label)
      ? "/p/$projectId/seo"
      : "/p/$projectId/explore"
    : null;
}
