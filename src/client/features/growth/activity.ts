import { useQuery } from "@tanstack/react-query";
import { projectsQueryOptions } from "@/client/features/projects/projectQueries";
import { normalizeHost } from "@/shared/hubPath";
import {
  activitySnapshot,
  type ActivitySnapshot,
} from "@/types/schemas/growth";
import { getProductActivity } from "@/serverFunctions/growth";
import { getClientAuthMode } from "@/lib/auth-mode";

export type Period = 7 | 30 | 90;
export const snapshotKey = (projectId: string) =>
  "seenly-activity-v1:" + projectId;

export function useActivity(projectId: string, days: Period = 30) {
  const projects = useQuery(projectsQueryOptions());
  const project = projects.data?.find((p) => p.id === projectId);
  const supported =
    getClientAuthMode() === "local_noauth" &&
    normalizeHost(project?.domain) === "weightracker.app";
  const local = useQuery({
    queryKey: ["activityFile", projectId],
    enabled: supported,
    staleTime: Infinity,
    queryFn: (): ActivitySnapshot | null => {
      const data = localStorage.getItem(snapshotKey(projectId));
      return data ? activitySnapshot.parse(JSON.parse(data)) : null;
    },
  });
  const live = useQuery({
    queryKey: ["activityReport", projectId, days],
    enabled: supported,
    staleTime: 300_000,
    queryFn: () => getProductActivity({ data: { projectId, days } }),
  });
  const remote = live.data?.ok ? live.data.value : null;
  const error = live.isError
    ? "Could not reach the app."
    : live.data && !live.data.ok
      ? live.data.message
      : null;
  return {
    supported,
    loading:
      projects.isPending || (supported && (live.isPending || local.isPending)),
    error,
    remote,
    local: local.data,
    report: remote ?? local.data ?? null,
  };
}
