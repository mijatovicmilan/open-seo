import { GscService } from "@/server/features/gsc/services/GscService";
import { BingRepository } from "@/server/features/bing/repositories/BingRepository";
import { getActivePosthogSource } from "@/server/features/posthog/services/posthogSource";
import type { HubNeed } from "./types";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): needs of the
// connectors that read through a connection the app already has (Search
// Console, Bing Webmaster Tools, PostHog). Each points at its card on the
// Integrations page.

export async function needsSearchConsole(
  projectId: string,
): Promise<HubNeed[]> {
  return (await GscService.getConnection(projectId))
    ? []
    : [
        {
          code: "gsc",
          message: "Connect Search Console first.",
          href: "#search-console",
        },
      ];
}

export async function needsBing(projectId: string): Promise<HubNeed[]> {
  return (await BingRepository.getConnection(projectId))
    ? []
    : [
        {
          code: "bing",
          message: "Connect Bing Webmaster Tools first.",
          href: "#bing-webmaster",
        },
      ];
}

export async function needsPosthog(projectId: string): Promise<HubNeed[]> {
  const source = await getActivePosthogSource(projectId);
  if (!source) {
    return [
      {
        code: "posthog",
        message: "Choose PostHog as the analytics source first.",
        href: "#google-analytics",
      },
    ];
  }
  return source.credential
    ? []
    : [
        {
          code: "posthog",
          message: "Add a PostHog key to the analytics source.",
          href: "#google-analytics",
        },
      ];
}
