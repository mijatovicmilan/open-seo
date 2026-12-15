import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { getHubSources, refreshHubConnector } from "@/serverFunctions/hub";
import { isStale } from "./hubStatus";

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

/** Refresh now: runs one connector at once, the same action wherever it
 *  is offered (the Sources list, the dashboard's data health). */
export function useRefreshSource(
  projectId: string,
  source: Pick<HubSource, "id" | "label">,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      refreshHubConnector({ data: { projectId, connector: source.id } }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({
        queryKey: hubSourcesQueryKey(projectId),
      });
      void queryClient.invalidateQueries({ queryKey: ["hubFlow", projectId] });
      if (result.ok)
        toast.success(result.message ?? `${source.label} is up to date.`);
      else toast.error(result.message ?? `${source.label} could not refresh.`);
    },
  });
}

/** Scrolls to the element the URL's hash names once `ready` (its content
 *  has loaded, so it no longer moves), when the hash starts with
 *  `prefix`, and gives that hash for a moment so the element can be
 *  marked. */
export function useHashTarget(prefix: string, ready: boolean): string | null {
  const hash = useRouterState({ select: (state) => state.location.hash });
  const [target, setTarget] = useState<string | null>(null);
  useEffect(() => {
    if (!ready || !hash || !hash.startsWith(prefix)) return;
    document
      .getElementById(hash)
      ?.scrollIntoView({ block: "start", behavior: "smooth" });
    setTarget(hash);
    const timer = window.setTimeout(() => setTarget(null), 2400);
    return () => window.clearTimeout(timer);
  }, [ready, hash, prefix]);
  return target;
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

/** The status words the Sources list and the dashboard's data health
 *  share. */
export function sourceStatus(source: HubSource): HubSourceStatus {
  if (!source.available) return { label: "Coming soon" };
  if (!source.enabled) return { label: "Not connected" };
  if (source.needs.length > 0) return { label: "Needs setup", tone: "warn" };
  if (source.lastRun?.status === "error")
    return { label: "Failing", tone: "bad" };
  if (!source.lastSuccessAt) return { label: "Waiting" };
  if (isStale(source.lastSuccessAt, source.cadence)) {
    return { label: "Stale", tone: "warn" };
  }
  return { label: "Connected", tone: "ok" };
}
