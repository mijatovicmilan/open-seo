import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import {
  getDiscoveryInbox,
  getDiscoveryPage,
  getDiscoveryPages,
} from "@/serverFunctions/hub-discovery";
import type {
  DiscoveryRange,
  DiscoveryViewFilter,
} from "@/types/schemas/hub-discovery";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): the
// Discovery screen's queries and the URL state its parts share.

export type DiscoveryPagesData = Awaited<ReturnType<typeof getDiscoveryPages>>;
export type DiscoveryRow = DiscoveryPagesData["pages"][number];
export type DiscoveryPageData = Awaited<ReturnType<typeof getDiscoveryPage>>;
export type DiscoveryInboxData = Awaited<ReturnType<typeof getDiscoveryInbox>>;
export type InboxItem = DiscoveryInboxData["open"][number];

export type DiscoveryView = {
  days: DiscoveryRange;
  filter: DiscoveryViewFilter;
  q: string;
  page: string | null;
  change: string | null;
};

export function discoveryPagesOptions(projectId: string, days: DiscoveryRange) {
  return queryOptions({
    queryKey: ["hubDiscovery", projectId, "pages", days] as const,
    queryFn: () => getDiscoveryPages({ data: { projectId, days } }),
    staleTime: 60_000,
    // The range switch keeps the last rows on screen until the new ones land.
    placeholderData: keepPreviousData,
  });
}

export function discoveryPageOptions(
  projectId: string,
  days: DiscoveryRange,
  path: string,
  change: string | null,
) {
  return queryOptions({
    queryKey: ["hubDiscovery", projectId, "page", days, path, change] as const,
    queryFn: () =>
      getDiscoveryPage({
        data: { projectId, days, path, ...(change ? { change } : {}) },
      }),
    staleTime: 60_000,
    // Picking another change keeps the drawer's read until the new one
    // lands. The drawer remounts per page, so a new page never shows the
    // last one's data.
    placeholderData: keepPreviousData,
  });
}

export function discoveryInboxOptions(projectId: string) {
  return queryOptions({
    queryKey: ["hubDiscovery", projectId, "inbox"] as const,
    queryFn: () => getDiscoveryInbox({ data: { projectId } }),
    staleTime: 60_000,
  });
}

/** "Dec 12" for a YYYY-MM-DD day. */
export function shortDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export const SEVERITY_COLOR: Record<string, string> = {
  info: "var(--o-info)",
  good: "var(--o-good)",
  warn: "var(--o-warn)",
  bad: "var(--o-bad)",
};
