import { queryOptions } from "@tanstack/react-query";
import { getQualityOverview } from "@/serverFunctions/hub-quality";

// Seenly growth hub, area F (Quality): the Quality screen's one query.

export type QualityOverview = Awaited<ReturnType<typeof getQualityOverview>>;
export type QualityIssue = QualityOverview["issues"][number];
export type QualityAnnotation = QualityOverview["annotations"][number];
export type QualityScope = QualityIssue["scope"];

/** What the Quality screen's switch calls each scope. */
export const SCOPE_LABEL: Record<QualityScope, string> = {
  web: "Site",
  api: "API",
  app: "Mobile app",
};

export function qualityOverviewOptions(projectId: string) {
  return queryOptions({
    queryKey: ["hubQuality", projectId] as const,
    queryFn: () => getQualityOverview({ data: { projectId } }),
    staleTime: 60_000,
  });
}

/** "Dec 12" for a YYYY-MM-DD day. */
export function shortDay(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}
