import type { CruxMetric } from "@/types/schemas/hub-quality";
import { utcDaysBefore } from "../hubDb";
import { APP_ANNOTATION_SOURCE } from "./annotationScope";
import { QualityRepository } from "./QualityRepository";

// Seenly growth hub, area F (Quality): what the Quality screen shows. The
// origin's Core Web Vitals history, the latest numbers per page, Sentry
// issues of the last 30 days and every source's annotations, each with its
// scope: the site, or the mobile app (its Sentry projects).

const ISSUE_DAYS = 30;
const ISSUE_LIMIT = 200;
const ANNOTATION_DAYS = 180;
const ANNOTATION_LIMIT = 500;

export type PageVitals = {
  path: string;
  periodEnd: string;
  p75: Partial<Record<CruxMetric, number | null>>;
};

async function getOverview(projectId: string) {
  const now = new Date();
  const [crux, issues, annotations] = await Promise.all([
    QualityRepository.listCrux(projectId),
    QualityRepository.listSentryIssues(
      projectId,
      `${utcDaysBefore(now, ISSUE_DAYS)}T00:00:00Z`,
      ISSUE_LIMIT,
    ),
    QualityRepository.listAnnotations(
      projectId,
      utcDaysBefore(now, ANNOTATION_DAYS),
      ANNOTATION_LIMIT,
      "all",
    ),
  ]);

  // Each page's latest collection period, all devices.
  const pages = new Map<string, PageVitals>();
  for (const row of crux) {
    if (row.path === "" || row.formFactor !== "ALL") continue;
    const page = pages.get(row.path);
    if (!page || row.periodEnd > page.periodEnd) {
      pages.set(row.path, {
        path: row.path,
        periodEnd: row.periodEnd,
        p75: { [row.metric]: row.p75 },
      });
    } else if (row.periodEnd === page.periodEnd) {
      page.p75[row.metric] = row.p75;
    }
  }

  return {
    origin: crux
      .filter((row) => row.path === "")
      .map(({ formFactor, periodEnd, metric, p75, good, poor }) => ({
        formFactor,
        periodEnd,
        metric,
        p75,
        good,
        poor,
      })),
    pages: [...pages.values()],
    issues: issues.map(({ projectId: _project, ...issue }) => issue),
    annotations: annotations.map(({ projectId: _project, ...note }) =>
      note.source === APP_ANNOTATION_SOURCE
        ? { ...note, source: "sentry", scope: "app" as const }
        : { ...note, scope: "web" as const },
    ),
  };
}

export const QualityService = { getOverview } as const;
