import { normalizeHost } from "@/shared/hubPath";
import { utcDaysBefore } from "../hubDb";
import {
  cwvChanges,
  fetchCruxHistory,
  type CruxFormFactor,
} from "../quality/cruxApi";
import {
  QualityRepository,
  type AnnotationInput,
  type CruxHistoryRow,
} from "../quality/QualityRepository";
import { SitePagesRepository } from "../repositories/SitePagesRepository";
import { defineConnector, HubSetupError } from "../types";
import { formatCount } from "@/shared/format";

// Seenly growth hub, area F (Quality): the Chrome UX Report History API
// for the site's origin (all devices, phones, desktops) and its top pages
// (all devices) into hub_crux_history, once a day; each time a Core Web
// Vital crosses into another rating becomes an annotation. Sites without
// enough Chrome visitors have no CrUX record: the run says so and stores
// nothing.

// Top pages checked per run: by sessions when Traffic has them, else the
// home page and the sitemap's first pages.
const MAX_PAGES = 10;
const OTHER_FORM_FACTORS: readonly CruxFormFactor[] = ["PHONE", "DESKTOP"];

async function candidatePaths(projectId: string, now: Date): Promise<string[]> {
  const [visited, listed] = await Promise.all([
    QualityRepository.topLandingPaths(
      projectId,
      utcDaysBefore(now, 28),
      MAX_PAGES,
    ),
    SitePagesRepository.listInSitemap(projectId),
  ]);
  const paths = new Set(["/", ...visited]);
  for (const page of listed) {
    if (paths.size >= MAX_PAGES) break;
    paths.add(page.path);
  }
  return [...paths].slice(0, MAX_PAGES);
}

/** Recomputes the rating-change marks from the whole stored history. */
async function annotateChanges(projectId: string, origin: string) {
  const rows = (await QualityRepository.listCrux(projectId)).filter(
    (row) => row.formFactor === "ALL",
  );
  const byPath = new Map<string, CruxHistoryRow[]>();
  for (const row of rows) {
    byPath.set(row.path, [...(byPath.get(row.path) ?? []), row]);
  }
  const annotations: AnnotationInput[] = [];
  for (const [path, history] of byPath) {
    for (const change of cwvChanges(history)) {
      annotations.push({
        projectId,
        source: "crux",
        externalId: `${path || "origin"}:${change.metric}:${change.periodEnd}`,
        kind: "cwv_change",
        date: change.periodEnd,
        at: null,
        path: path || null,
        title: change.title,
        detail: change.detail,
        url: `https://pagespeed.web.dev/analysis?url=${encodeURIComponent(`${origin}${path || "/"}`)}`,
        severity: change.severity,
      });
    }
  }
  await QualityRepository.replaceAnnotations(
    { projectId, source: "crux", kind: "cwv_change" },
    annotations,
  );
  return annotations.length;
}

export const cruxConnector = defineConnector({
  id: "crux",
  label: "Chrome UX Report",
  description:
    "Real visitors' Core Web Vitals for the site and its top pages, week by week.",
  cadence: { every: "day", afterHourUtc: 6 },
  available: true,
  credential: {
    provider: "crux",
    label: "Google API key with the Chrome UX Report API",
    help: "Google Cloud console → APIs & Services: enable the Chrome UX Report API and create an API key.",
    fields: [{ name: "apiKey", label: "API key", env: "GOOGLE_API_KEY" }],
  },
  needs: async ({ project }) =>
    normalizeHost(project.domain)
      ? []
      : [
          {
            code: "domain",
            message: "Give the project its website's domain.",
            href: "/p/$projectId/settings",
          },
        ],
  check: async ({ project, secret }) => {
    const site = normalizeHost(project.domain);
    if (!secret || !site) return;
    // A 404 (no data for the site yet) still proves the key works.
    await fetchCruxHistory(secret, { origin: `https://${site}` }, "ALL");
  },
  run: async ({ project, secret, now, saveState }) => {
    const site = normalizeHost(project.domain);
    if (!site) throw new HubSetupError("The project has no domain.");
    if (!secret) throw new HubSetupError("Add a Google API key.");

    let origin: string | null = null;
    const stored: CruxHistoryRow[] = [];
    for (const candidate of [`https://${site}`, `https://www.${site}`]) {
      const rows = await fetchCruxHistory(secret, { origin: candidate }, "ALL");
      if (!rows) continue;
      origin = candidate;
      for (const row of rows) {
        stored.push({
          projectId: project.id,
          path: "",
          formFactor: "ALL",
          ...row,
        });
      }
      break;
    }
    if (!origin) {
      await saveState({
        origin: null,
        pages: [],
        checkedAt: now.toISOString(),
      });
      return {
        rowsWritten: 0,
        message: `Chrome has no field data for ${site} yet: CrUX needs more Chrome visitors over 28 days.`,
      };
    }

    for (const formFactor of OTHER_FORM_FACTORS) {
      const rows = await fetchCruxHistory(secret, { origin }, formFactor);
      for (const row of rows ?? []) {
        stored.push({ projectId: project.id, path: "", formFactor, ...row });
      }
    }

    // Page-level records exist only for pages with enough visitors.
    const paths = await candidatePaths(project.id, now);
    const pages: string[] = [];
    for (const path of paths) {
      const rows = await fetchCruxHistory(
        secret,
        { url: `${origin}${path}` },
        "ALL",
      );
      if (!rows?.length) continue;
      pages.push(path);
      for (const row of rows) {
        stored.push({ projectId: project.id, path, formFactor: "ALL", ...row });
      }
    }

    await QualityRepository.upsertCrux(stored);
    const changes = await annotateChanges(project.id, origin);
    await saveState({ origin, pages, checkedAt: now.toISOString() });

    const dataThrough = stored.reduce<string | null>(
      (latest, row) =>
        !latest || row.periodEnd > latest ? row.periodEnd : latest,
      null,
    );
    const parts = [
      `${origin.replace("https://", "")}: ${formatCount(pages.length)} of ${formatCount(paths.length)} top pages have their own data`,
    ];
    if (changes > 0)
      parts.push(`${formatCount(changes)} rating changes marked`);
    return {
      rowsWritten: stored.length,
      dataThrough,
      message: parts.join(", "),
    };
  },
});
