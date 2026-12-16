import { sort } from "remeda";
import { normalizeHost, normalizePath } from "@/shared/hubPath";
import { utcDay, utcDaysBefore } from "../hubDb";
import { HubRepository } from "../repositories/HubRepository";
import { HubConnectorService } from "../services/HubConnectorService";
import { HubRunner } from "../services/HubRunner";
import { HubSetupError } from "../types";
import { BingAiCsvError, parseBingAiCsv } from "./bingAiCsv";
import { BingAiRepository } from "./BingAiRepository";
import {
  BingIndexRepository,
  type BingUrlInfoRow,
} from "./BingIndexRepository";
import { GscAiRepository } from "./GscAiRepository";
import { historyStart, indexHistory } from "./indexHistory";
import { DAILY_BUDGET } from "./inspectionSync";
import {
  InspectionRepository,
  type InspectionRow,
} from "./InspectionRepository";
import {
  bingState,
  googleState,
  IN_SITEMAP_BY_MISTAKE,
  notIndexedReason,
  notMeantToRank,
  type ReasonSource,
} from "./pageStatus";

// Seenly growth hub, Index (fork feature, see FORK-CHANGES.md): the Index
// screen's data. One row per page, keyed by path: Google's verdict and its
// reason, Bing's state, and the page's AI search numbers; then the reasons
// pages are not indexed, each with its fix. Pages are few (a site's
// sitemap), so the rows are joined here rather than in SQL.

const AI_DAYS = 28;
const CHART_DAYS = 90;
const BING_PROOF_DAYS = 90;
const MAX_UPLOAD_ROWS = 50_000;
/** Example pages listed per reason. */
const MAX_REASON_PAGES = 100;

function urlFor(domain: string | null, path: string): string {
  return domain ? `https://${normalizeHost(domain)}${path}` : path;
}

function byPath<T extends { path: string }>(rows: T[]): Map<string, T> {
  return new Map(rows.map((row) => [row.path, row]));
}

/** Google's side of a page row, from its newest inspection. */
function googleFacts(
  path: string,
  inspection: InspectionRow | null,
  bing: BingUrlInfoRow | null,
) {
  const google = googleState(inspection);
  const notMeant = notMeantToRank(path, inspection, bing?.httpStatus ?? null);
  const reason =
    google === "not_indexed" && !notMeant
      ? notIndexedReason(inspection?.coverageState ?? null)
      : null;
  const canonical = inspection?.googleCanonical ?? null;
  return {
    google,
    notMeantToRank: notMeant,
    coverageState: inspection?.coverageState ?? null,
    reason: reason ? { key: reason.key, label: reason.label } : null,
    lastCrawlTime: inspection?.lastCrawlTime ?? null,
    // Google's canonical when it is not the one the page declares.
    otherCanonical:
      canonical && canonical !== inspection?.userCanonical ? canonical : null,
    inspectionLink: inspection?.inspectionLink ?? null,
  };
}

/** Bing's side of a page row: GetUrlInfo plus Bing's page impressions. */
function bingFacts(info: BingUrlInfoRow | null, impressions: number) {
  return {
    bing:
      info || impressions > 0
        ? bingState({ impressions, lastCrawledAt: info?.lastCrawledAt ?? null })
        : ("unknown" as const),
    bingImpressions: impressions,
    bingCrawledAt: info?.lastCrawledAt ?? null,
    bingHttpStatus: info?.httpStatus ?? null,
  };
}

async function getOverview(projectId: string, now = new Date()) {
  const project = await HubRepository.getProject(projectId);
  const domain = project?.domain ?? null;
  const site = normalizeHost(domain);
  const nowIso = now.toISOString();
  const aiRange = { start: utcDaysBefore(now, AI_DAYS), end: utcDay(now) };
  const [sitePages, latest, queue, bingInfo, bingShown, aiPages, aiDays] =
    await Promise.all([
      InspectionRepository.listSitePages(projectId),
      InspectionRepository.listLatest(projectId),
      InspectionRepository.listQueue(projectId),
      BingIndexRepository.listInfo(projectId),
      BingIndexRepository.listPageImpressions(
        projectId,
        utcDaysBefore(now, BING_PROOF_DAYS),
      ),
      GscAiRepository.listPages(projectId, aiRange),
      GscAiRepository.listDays(projectId, {
        start: utcDaysBefore(now, CHART_DAYS),
        end: utcDay(now),
      }),
    ]);
  const [surfaces, used, queueStatus, answers] = await Promise.all([
    GscAiRepository.listSurfaces(projectId, aiRange),
    InspectionRepository.countSince(
      projectId,
      new Date(now.getTime() - 86_400_000).toISOString(),
    ),
    InspectionRepository.queueStatus(projectId, nowIso),
    InspectionRepository.listHistory(projectId, historyStart(now)),
  ]);

  const bingImpressions = new Map<string, number>();
  for (const row of bingShown) {
    let host: string | null = null;
    try {
      host = normalizeHost(new URL(row.url).hostname);
    } catch {
      continue;
    }
    const path = normalizePath(row.url);
    if (!path || (site && host !== site)) continue;
    bingImpressions.set(
      path,
      (bingImpressions.get(path) ?? 0) + row.impressions,
    );
  }
  const inspections = byPath(latest);
  const queued = byPath(queue);
  const bing = byPath(bingInfo);
  const ai = byPath(aiPages);
  const listed = byPath(sitePages);
  const paths = new Set([
    ...listed.keys(),
    ...inspections.keys(),
    ...aiPages.filter((row) => row.impressions > 0).map((row) => row.path),
  ]);

  const pages = [...paths].map((path) => {
    const info = bing.get(path) ?? null;
    const next = queued.get(path) ?? null;
    return {
      path,
      url: listed.get(path)?.url ?? urlFor(domain, path),
      inSitemap: listed.get(path)?.inSitemap ?? false,
      ...googleFacts(path, inspections.get(path) ?? null, info),
      nextCheckAt: next?.dueAt ?? null,
      lastError: next?.lastError ?? null,
      ...bingFacts(info, bingImpressions.get(path) ?? 0),
      aiImpressions: ai.get(path)?.impressions ?? 0,
      aiClicks: ai.get(path)?.clicks ?? 0,
    };
  });

  const history = indexHistory(
    answers,
    new Map(bingInfo.map((row) => [row.path, row.httpStatus])),
    now,
  );
  const reasons = new Map<
    string,
    {
      key: string;
      label: string;
      fix: string;
      source: ReasonSource;
      count: number;
      /** The first pages with this reason, for the list it opens. */
      paths: string[];
      /** Pages with this reason at the end of each history day. */
      trend: number[];
    }
  >();
  const addReason = (
    reason: { key: string; label: string; fix: string; source: ReasonSource },
    path: string,
  ) => {
    const entry = reasons.get(reason.key) ?? {
      ...reason,
      count: 0,
      paths: [],
      trend: history.reasons.get(reason.key) ?? [],
    };
    entry.count += 1;
    if (entry.paths.length < MAX_REASON_PAGES) entry.paths.push(path);
    reasons.set(reason.key, entry);
  };
  for (const page of pages) {
    if (page.reason) addReason(notIndexedReason(page.coverageState), page.path);
    if (
      page.inSitemap &&
      page.notMeantToRank &&
      page.notMeantToRank !== "utility"
    ) {
      addReason(IN_SITEMAP_BY_MISTAKE, page.path);
    }
  }

  const count = (test: (page: (typeof pages)[number]) => boolean) =>
    pages.filter(test).length;
  return {
    pages,
    reasons: sort([...reasons.values()], (a, b) => b.count - a.count),
    /** Indexed and not indexed (should rank) at the end of each day since
     *  the first inspection, up to 90 days. */
    history: history.days,
    summary: {
      pages: pages.length,
      indexed: count((page) => page.google === "indexed"),
      notIndexed: count((page) => page.reason !== null),
      notMeantToRank: count((page) => page.notMeantToRank !== null),
      notInspected: count(
        (page) => page.google === "unknown" && page.notMeantToRank === null,
      ),
      /** Pages URL Inspection has answered for, whatever the answer. */
      inspected: count((page) => page.google !== "unknown"),
      bingIndexed: count((page) => page.bing === "indexed"),
      bingCrawled: count((page) => page.bing === "crawled"),
      bingChecked: bingInfo.length,
    },
    ai: {
      days: AI_DAYS,
      impressions: surfaces.reduce((sum, row) => sum + row.impressions, 0),
      clicks: surfaces.reduce((sum, row) => sum + row.clicks, 0),
      surfaces,
      daily: aiDays,
    },
    inspection: {
      ...queueStatus,
      usedLast24h: used,
      dailyBudget: DAILY_BUDGET,
    },
  };
}

/** Puts a page at the front of the URL Inspection queue. */
async function recheckPage(projectId: string, rawPath: string) {
  const path = normalizePath(rawPath);
  if (!path) throw new HubSetupError("That is not a page path.");
  const project = await HubRepository.getProject(projectId);
  const page = (await InspectionRepository.listSitePages(projectId)).find(
    (row) => row.path === path,
  );
  const url =
    page?.url ?? (project?.domain ? urlFor(project.domain, path) : null);
  if (!url) throw new HubSetupError("Give the project its domain first.");
  await InspectionRepository.requeue({
    projectId,
    path,
    url,
    nowIso: new Date().toISOString(),
  });
}

async function getBingAi(projectId: string) {
  const imports = await BingAiRepository.listImports(projectId);
  const latestPages = imports.find((entry) => entry.kind === "pages");
  const latestQueries = imports.find((entry) => entry.kind === "queries");
  const [pages, queries, daily] = await Promise.all([
    latestPages ? BingAiRepository.listPages(latestPages.id) : [],
    latestQueries ? BingAiRepository.listQueries(latestQueries.id, 100) : [],
    BingAiRepository.listDaily(projectId),
  ]);
  return {
    imports,
    pages: { from: latestPages ?? null, rows: pages },
    queries: { from: latestQueries ?? null, rows: queries },
    daily,
  };
}

/** Stores one uploaded export. The first upload switches the connector on,
 *  and every upload is logged as a run so the screen shows its freshness. */
async function importBingAi(input: {
  organizationId: string;
  projectId: string;
  fileName: string;
  text: string;
}) {
  let parsed;
  try {
    parsed = parseBingAiCsv(input.text, input.fileName);
  } catch (error) {
    if (error instanceof BingAiCsvError) throw new HubSetupError(error.message);
    throw error;
  }
  if (parsed.rows.length === 0) {
    throw new HubSetupError("The export has a header but no rows.");
  }
  if (parsed.rows.length > MAX_UPLOAD_ROWS) {
    throw new HubSetupError(
      `The export has ${parsed.rows.length} rows; at most ${MAX_UPLOAD_ROWS} fit.`,
    );
  }
  await BingAiRepository.insertImport({
    id: crypto.randomUUID(),
    projectId: input.projectId,
    fileName: input.fileName,
    importedAt: new Date().toISOString(),
    parsed,
  });
  const rows = await HubRepository.listProjectConnectorRows(input.projectId);
  if (!rows.some((row) => row.connector === "bing_ai" && row.enabled)) {
    await HubConnectorService.connect({
      organizationId: input.organizationId,
      projectId: input.projectId,
      connector: "bing_ai",
      key: { kind: "none" },
      config: {},
    });
  }
  await HubRunner.runNow(input.projectId, "bing_ai");
  return { kind: parsed.kind, rows: parsed.rows.length };
}

async function deleteBingAiImport(projectId: string, importId: string) {
  if (!(await BingAiRepository.deleteImport(projectId, importId))) {
    throw new HubSetupError("That upload is already gone.");
  }
}

export const IndexService = {
  getOverview,
  recheckPage,
  getBingAi,
  importBingAi,
  deleteBingAiImport,
} as const;
