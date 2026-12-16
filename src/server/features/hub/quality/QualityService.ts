import { QUALITY_DAYS, type CruxMetric } from "@/types/schemas/hub-quality";
import { KEEP_ISSUES_DAYS, WINDOW_DAYS } from "../connectors/sentry";
import { addDays, utcDay, utcDaysBefore } from "../hubDb";
import { HubRepository } from "../repositories/HubRepository";
import { SENTRY_SOURCE, type SentryScope } from "./annotationScope";
import { QualityRepository } from "./QualityRepository";

// Seenly growth hub, area F (Quality): what the Quality screen shows. The
// origin's Core Web Vitals history, the latest numbers per page, Sentry
// issues seen in the screen's span (and how many were new, against the
// span before) and every source's annotations, each with its
// scope: the site, the backend API or the mobile app (their Sentry
// projects).

const ISSUE_DAYS = QUALITY_DAYS;
const ISSUE_LIMIT = 200;
const ANNOTATION_DAYS = 180;
const ANNOTATION_LIMIT = 500;

/** An annotation's scope by its source: the API's and the app's Sentry
 *  marks have their own; every other source's are the site's. */
const scopeOf = (source: string) =>
  source === SENTRY_SOURCE.app
    ? ("app" as const)
    : source === SENTRY_SOURCE.api
      ? ("api" as const)
      : ("web" as const);

export type PageVitals = {
  path: string;
  periodEnd: string;
  p75: Partial<Record<CruxMetric, number | null>>;
};

async function getOverview(projectId: string) {
  const now = new Date();
  const [crux, issues, annotations, newIssues] = await Promise.all([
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
    getNewErrors(projectId, ISSUE_DAYS, now),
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
    annotations: annotations.map(({ projectId: _project, ...note }) => {
      const scope = scopeOf(note.source);
      return {
        ...note,
        source: scope === "web" ? note.source : SENTRY_SOURCE.web,
        scope,
      };
    }),
    /** Issues first seen in the screen's span and the span before. */
    newIssues,
  };
}

/** Sentry issues first seen in the last `days` UTC days (today included)
 *  and in the same span before, for the site, the API and the app. The previous
 *  span is partial when it starts before the issues Sentry could have
 *  given: those active in the 14 days before the connector was set up,
 *  within the 90 days issues are kept. */
async function getNewErrors(projectId: string, days: number, now = new Date()) {
  const end = utcDay(now);
  const start = addDays(end, -(days - 1));
  const previousStart = addDays(start, -days);
  const [rows, connectors] = await Promise.all([
    QualityRepository.countNewIssues(projectId, previousStart, start),
    HubRepository.listProjectConnectorRows(projectId),
  ]);
  const sentry = connectors.find((row) => row.connector === "sentry");
  const kept = addDays(end, -KEEP_ISSUES_DAYS);
  const read = sentry
    ? addDays(sentry.createdAt.slice(0, 10), -WINDOW_DAYS)
    : null;
  const coveredFrom = read && read > kept ? read : kept;
  const counts = (scope: SentryScope) => {
    const row = rows.find((entry) => entry.scope === scope);
    return { current: row?.current ?? 0, previous: row?.previous ?? 0 };
  };
  return {
    start,
    end,
    web: counts("web"),
    api: counts("api"),
    app: counts("app"),
    /** The first day whose new issues Sentry could have given. */
    coveredFrom,
    previousPartial: coveredFrom > previousStart,
  };
}

export const QualityService = { getOverview, getNewErrors } as const;
