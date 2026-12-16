import { SitePagesRepository } from "../repositories/SitePagesRepository";
import { readSitemaps } from "../sitemap/sitemapReader";
import { defineConnector, HubSetupError } from "../types";
import { formatCount } from "@/shared/format";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): the site's pages
// from its sitemaps into hub_site_pages, once a day for every project with
// a domain. Core connector, not an area's.

export const sitemapConnector = defineConnector({
  id: "sitemap",
  label: "Sitemap",
  description:
    "Reads the site's sitemaps every day, so every page is known before any visit, crawl or search impression lands on it.",
  cadence: { every: "day" },
  available: true,
  defaultOn: true,
  needs: async ({ project }) =>
    project.domain
      ? []
      : [
          {
            code: "domain",
            message: "Give the project its website's domain.",
            href: "/p/$projectId/settings",
          },
        ],
  run: async ({ project, now }) => {
    if (!project.domain) throw new HubSetupError("The project has no domain.");
    const read = await readSitemaps(project.domain);
    if (read.pages.length === 0) {
      const why = read.failures[0];
      throw new HubSetupError(
        why
          ? `No pages found: ${why.url} answered ${why.reason}.`
          : "No sitemap found in robots.txt or at /sitemap.xml.",
      );
    }
    const { added, removed } = await SitePagesRepository.syncFromSitemap(
      project.id,
      read.pages,
      now.toISOString(),
    );
    const parts = [`${formatCount(read.pages.length)} pages`];
    if (added > 0) parts.push(`${formatCount(added)} new`);
    if (removed > 0) parts.push(`${formatCount(removed)} dropped out`);
    return { rowsWritten: read.pages.length, message: parts.join(", ") };
  },
});
