import { queryOptions } from "@tanstack/react-query";
import { getHubSources } from "@/serverFunctions/hub";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): one query for
// every connector's status, shared by the Sources section and the screens.

export type HubSources = Awaited<ReturnType<typeof getHubSources>>;
export type HubSource = HubSources["sources"][number];

export function hubSourcesQueryKey(projectId: string) {
  return ["hubSources", projectId] as const;
}

export function hubSourcesOptions(projectId: string) {
  return queryOptions({
    queryKey: hubSourcesQueryKey(projectId),
    queryFn: () => getHubSources({ data: { projectId } }),
    staleTime: 30_000,
  });
}

/** "/p/$projectId/settings" with the id filled in; anchors go to the
 *  Integrations page. */
export function needHref(projectId: string, href: string): string {
  if (href.startsWith("#")) {
    return `/p/${projectId}/settings/integrations${href}`;
  }
  return href.replace("$projectId", projectId);
}

export type HubSourceStatus = {
  label: string;
  tone?: "ok" | "warn" | "bad";
};

export function sourceStatus(source: HubSource): HubSourceStatus {
  if (!source.available) return { label: "Coming soon" };
  if (!source.enabled) return { label: "Not connected" };
  if (source.needs.length > 0) return { label: "Needs setup", tone: "warn" };
  if (source.lastRun?.status === "error")
    return { label: "Failing", tone: "bad" };
  return { label: "Connected", tone: "ok" };
}
