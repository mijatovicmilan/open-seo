import { GscService } from "@/server/features/gsc/services/GscService";
import { safeHttpUrl } from "@/shared/safe-url";
import { gscSetupError } from "./gscAiSync";
import { InspectionRepository } from "./InspectionRepository";
import { googleState, notMeantToRank } from "./pageStatus";
import { formatCount } from "@/shared/format";

// Seenly growth hub, Index (fork feature, see FORK-CHANGES.md): works
// through the URL Inspection queue 20 pages an hour, spread through the
// day. Search Console allows 2,000 inspections per property per day and
// 600 a minute; the app's own URL Inspection and the MCP tool use the same
// quota, so the hub keeps to half the day's quota (20 an hour is at most
// 480 a day). Hourly rather than every 5-minute tick, so one connector
// doesn't take the runner's starts on every tick. Each page is checked
// again later: indexed pages every two weeks, the rest weekly, pages not
// meant to rank monthly, and failures retried with a growing pause.

export const DAILY_BUDGET = 1_000;
const PER_RUN = 20;
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

/** How many pages this run may inspect, given the last 24 hours' use. */
function batchSize(usedLast24h: number): number {
  return Math.max(0, Math.min(PER_RUN, DAILY_BUDGET - usedLast24h));
}

/** When a page is checked again after an answer. */
function nextCheck(
  now: Date,
  outcome:
    | { kind: "answer"; indexed: boolean; notMeantToRank: boolean }
    | { kind: "error"; attempts: number },
): string {
  if (outcome.kind === "error") {
    // 1 h, 2 h, 4 h … capped at a day.
    const wait = Math.min(DAY_MS, HOUR_MS * 2 ** (outcome.attempts - 1));
    return new Date(now.getTime() + wait).toISOString();
  }
  const days = outcome.notMeantToRank ? 30 : outcome.indexed ? 14 : 7;
  return new Date(now.getTime() + days * DAY_MS).toISOString();
}

export async function runInspections(projectId: string, now: Date) {
  const nowIso = now.toISOString();
  // New site pages join the queue, due at once.
  await InspectionRepository.syncQueue(projectId, nowIso);

  const used = await InspectionRepository.countSince(
    projectId,
    new Date(now.getTime() - DAY_MS).toISOString(),
  );
  const take = batchSize(used);
  const due =
    take > 0 ? await InspectionRepository.listDue(projectId, nowIso, take) : [];
  if (due.length === 0) {
    const status = await InspectionRepository.queueStatus(projectId, nowIso);
    const message =
      status.queued === 0
        ? "No pages known yet: the sitemap connector lists them first."
        : take === 0
          ? `Daily inspection budget used (${formatCount(used)}); resumes as it frees up.`
          : `${formatCount(status.queued)} pages checked; none due.`;
    return { rowsWritten: 0, message };
  }

  const results = await GscService.inspectUrls({
    projectId,
    urls: due.map((page) => page.url),
  }).then(
    (answer) => answer.results,
    (error: unknown) => {
      throw gscSetupError(error);
    },
  );

  const outcomes = due.map((page, index) => {
    const answer = results[index];
    const status = answer?.result?.indexStatusResult;
    if (!status?.verdict) {
      const attempts = page.attempts + 1;
      return {
        path: page.path,
        inspection: undefined,
        error: answer?.error ?? "Search Console sent no index status.",
        attempts,
        nextDueAt: nextCheck(now, { kind: "error", attempts }),
      };
    }
    const inspection = {
      inspectedAt: nowIso,
      verdict: status.verdict,
      coverageState: status.coverageState ?? null,
      indexingState: status.indexingState ?? null,
      robotsTxtState: status.robotsTxtState ?? null,
      pageFetchState: status.pageFetchState ?? null,
      crawledAs: status.crawledAs ?? null,
      lastCrawlTime: status.lastCrawlTime ?? null,
      googleCanonical: status.googleCanonical ?? null,
      userCanonical: status.userCanonical ?? null,
      richResultsVerdict: answer.result?.richResultsResult?.verdict ?? null,
      // Shown as a link: only an http(s) one is kept.
      inspectionLink: safeHttpUrl(answer.result?.inspectionResultLink),
    };
    return {
      path: page.path,
      inspection,
      error: undefined,
      nextDueAt: nextCheck(now, {
        kind: "answer",
        indexed: googleState(inspection) === "indexed",
        notMeantToRank: notMeantToRank(page.path, inspection, null) !== null,
      }),
    };
  });
  await InspectionRepository.record(projectId, outcomes);

  const inspected = outcomes.flatMap((outcome) =>
    outcome.inspection ? [outcome.inspection] : [],
  );
  const errors = outcomes.flatMap((outcome) =>
    outcome.error ? [outcome.error] : [],
  );
  const indexed = inspected.filter(
    (inspection) => googleState(inspection) === "indexed",
  ).length;
  const parts = [
    `${formatCount(inspected.length)} inspected (${formatCount(indexed)} indexed)`,
  ];
  if (errors.length > 0) {
    parts.push(`${formatCount(errors.length)} failed: ${errors[0]}`);
  }
  if (inspected.length === 0) {
    // Every inspection failed: a run error, so the Sources list shows it.
    throw new Error(parts.slice(1).join("; "));
  }
  return { rowsWritten: inspected.length, message: parts.join(", ") };
}
