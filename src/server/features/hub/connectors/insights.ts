import { defineConnector, HubSetupError } from "../types";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): the
// inbox's rules over every connected source, once a day after the daily
// sources have run. Core connector, on for every project with a domain.
// The run is loaded when it runs: it reads every area through the services
// that import this registry.

export const insightsConnector = defineConnector({
  id: "insights",
  label: "Discovery inbox",
  description:
    "Reads every connected source once a day and files what needs attention in Discovery's inbox, each with its evidence.",
  cadence: { every: "day", afterHourUtc: 8 },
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
    const { runInsights } = await import("../discovery/discoveryInsights");
    return runInsights(project, now);
  },
});
