// Fork addition (FORK-CHANGES.md): the Cmd+K search's items for one
// project. The lists load only while the search is open and reuse the
// screens' own queries, so an open screen's data is already there.
import { useQuery } from "@tanstack/react-query";
import {
  FileTextIcon,
  FolderSimpleIcon,
  GearSixIcon,
  NotebookIcon,
  PlugsConnectedIcon,
  TrayIcon,
} from "@phosphor-icons/react";
import { fmtInt } from "@/client/components/optic";
import {
  getProjectNavGroups,
  getProjectTools,
} from "@/client/navigation/items";
import { hubSourcesOptions } from "@/client/features/hub/hubQueries";
import {
  discoveryInboxOptions,
  discoveryPagesOptions,
  shortDay,
  SEVERITY_COLOR,
} from "@/client/features/hub/discovery/discoveryQueries";
import { projectsQueryOptions } from "@/client/features/projects/projectQueries";
import { reportsQueryKey } from "@/client/features/reports/shared";
import { listReports } from "@/serverFunctions/reports";
import { REPORT_APP_LIST_LIMIT } from "@/types/schemas/reports";
import type { SearchItem } from "./searchItems";

function settingsScreens(projectId: string): SearchItem[] {
  const p = `/p/${projectId}`;
  const screen = (title: string, href: string, keywords?: string) => ({
    id: `screen:${href}`,
    kind: "screen" as const,
    title,
    context: "Settings",
    href,
    keywords,
    icon: GearSixIcon,
  });
  return [
    screen("Project settings", `${p}/settings`, "domain name general"),
    screen(
      "Integrations",
      `${p}/settings/integrations`,
      "sources connect connectors attribution",
    ),
    screen("Context", `${p}/settings/context`, "brand audience"),
    screen("Agent setup", "/settings/agent", "mcp claude codex cursor"),
    screen("DataForSEO", "/settings/dataforseo", "api key balance"),
    screen("Settings", "/settings", "account theme"),
  ];
}

export function useSearchItems(projectId: string, open: boolean) {
  const enabled = open;
  const sources = useQuery({ ...hubSourcesOptions(projectId), enabled });
  const pages = useQuery({ ...discoveryPagesOptions(projectId, 28), enabled });
  const inbox = useQuery({ ...discoveryInboxOptions(projectId), enabled });
  const projects = useQuery({ ...projectsQueryOptions(), enabled });
  const reports = useQuery({
    queryKey: reportsQueryKey(projectId),
    queryFn: () =>
      listReports({ data: { projectId, limit: REPORT_APP_LIST_LIMIT } }),
    enabled,
  });

  const p = `/p/${projectId}`;
  const items: SearchItem[] = [];

  for (const group of [
    ...getProjectNavGroups(projectId),
    ...getProjectTools(projectId),
  ]) {
    for (const item of group.items) {
      const href = item.to.replace("$projectId", projectId);
      items.push({
        id: `screen:${href}`,
        kind: "screen",
        title: item.label,
        context: group.label,
        keywords: item.to.split("/").at(-1) || "dashboard",
        href,
        icon: item.icon,
      });
    }
  }
  items.push(...settingsScreens(projectId));

  for (const row of pages.data?.pages ?? []) {
    items.push({
      id: `page:${row.path}`,
      kind: "page",
      title: row.path,
      context: "Discovery",
      meta: row.visits.total
        ? `${fmtInt(row.visits.total)} ${row.visits.total === 1 ? "visit" : "visits"}`
        : undefined,
      href: `${p}/discovery?page=${encodeURIComponent(row.path)}`,
      icon: FileTextIcon,
    });
  }

  for (const insight of inbox.data?.open ?? []) {
    items.push({
      id: `insight:${insight.id}`,
      kind: "insight",
      title: insight.title,
      context: insight.path ? `Inbox · ${insight.path}` : "Inbox",
      meta: shortDay(insight.lastSeenAt.slice(0, 10)),
      href: insight.path
        ? `${p}/discovery?page=${encodeURIComponent(insight.path)}`
        : `${p}/discovery`,
      icon: TrayIcon,
      dot: SEVERITY_COLOR[insight.severity],
    });
  }

  for (const source of sources.data?.sources ?? []) {
    items.push({
      id: `source:${source.id}`,
      kind: "source",
      title: source.label,
      context: "Integrations",
      meta: source.connected ? "Connected" : "Not connected",
      keywords: "source connector refresh",
      href: `${p}/settings/integrations#source-${source.id}`,
      icon: PlugsConnectedIcon,
    });
  }

  for (const report of reports.data?.reports ?? []) {
    items.push({
      id: `report:${report.id}`,
      kind: "report",
      title: report.title,
      context: "Reports",
      meta: shortDay(report.createdAt.slice(0, 10)),
      href: `${p}/reports/${report.id}`,
      icon: NotebookIcon,
    });
  }

  for (const project of projects.data ?? []) {
    if (project.id === projectId) continue;
    items.push({
      id: `project:${project.id}`,
      kind: "project",
      title: project.name,
      context: project.domain ?? "Project",
      keywords: "switch project",
      href: `/p/${project.id}`,
      icon: FolderSimpleIcon,
    });
  }

  const loading = [sources, pages, inbox, projects, reports].some(
    (query) => query.isPending && query.fetchStatus !== "idle",
  );
  return { items, loading };
}
