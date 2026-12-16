import { BingRepository } from "@/server/features/bing/repositories/BingRepository";
import { GscHistoryRepository } from "@/server/features/gsc-history/repositories/GscHistoryRepository";
import { GscService } from "@/server/features/gsc/services/GscService";
import type { HubConnectorId } from "@/shared/hubConnectors";
import { HubConnectorService } from "../services/HubConnectorService";
import type { HubProject } from "../types";
import type { FlowSourceKey, FlowSourceState } from "./flowModel";

// Seenly growth hub, Flow (fork feature, see FORK-CHANGES.md): every source
// the flow reads, as one shape: the hub connectors from the Sources list,
// and the Search Console and Bing connections the app already has.

type Newest = { google: string | null; bing: string | null };

const failed = (error: string | null | undefined) =>
  error ? { status: "error", message: error } : null;

export async function loadSourceStates(project: HubProject, newest: Newest) {
  const [all, gsc, gscState, bing] = await Promise.all([
    HubConnectorService.getSources(project.id, project.organizationId),
    GscService.getConnection(project.id),
    GscHistoryRepository.getSyncState(project.id),
    BingRepository.getConnection(project.id),
  ]);
  const hub = (id: HubConnectorId): FlowSourceState => {
    const source = all.find((entry) => entry.id === id);
    return {
      id,
      label: source?.label ?? id,
      enabled: source?.enabled ?? false,
      href: `#source-${id}`,
      needs: (source?.needs ?? []).map((need) => ({
        message: need.message,
        href: need.href ?? null,
      })),
      lastSuccessAt: source?.lastSuccessAt ?? null,
      dataThrough: source?.dataThrough ?? null,
      lastRun: source?.lastRun
        ? { status: source.lastRun.status, message: source.lastRun.message }
        : null,
    };
  };

  const sources: Record<FlowSourceKey, FlowSourceState> = {
    cloudflare: hub("cloudflare"),
    sitemap: hub("sitemap"),
    url_inspection: hub("url_inspection"),
    bing_index: hub("bing_index"),
    gsc_ai: hub("gsc_ai"),
    posthog: hub("posthog_traffic"),
    app_store: hub("app_store"),
    google_play: hub("google_play"),
    paddle: hub("paddle"),
    revenuecat: hub("revenuecat"),
    search_console: {
      id: "search_console",
      label: "Search Console",
      enabled: gsc !== null,
      href: "#search-console",
      needs: [],
      lastSuccessAt: gscState?.lastSuccessAt ?? null,
      dataThrough: newest.google,
      lastRun: failed(gscState?.lastError),
    },
    bing: {
      id: "bing",
      label: "Bing Webmaster Tools",
      enabled: bing !== null,
      href: "#bing-webmaster",
      needs: [],
      lastSuccessAt: bing?.syncedAt ?? null,
      dataThrough: newest.bing,
      lastRun: failed(bing?.syncError),
    },
  };
  // The Sources list's own flag (the key and settings a billing source
  // runs with point at its sandbox), so every screen says the same.
  const sandboxed = all
    .filter((source) => source.enabled && source.testData)
    .map((source) => source.label);
  return { sources, sandboxed };
}
