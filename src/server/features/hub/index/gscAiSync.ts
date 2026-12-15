import {
  GscNotConnectedError,
  GscService,
  isExpectedGrantFailure,
} from "@/server/features/gsc/services/GscService";
import { GSC_API_MAX_ROW_LIMIT } from "@/server/features/gsc/searchAnalytics";
import { GscApiError } from "@/server/lib/gscErrors";
import { GSC_AI_SEARCH_TYPES } from "@/shared/hubEnums";
import { normalizeHost, normalizePath } from "@/shared/hubPath";
import { utcDay, utcDaysBefore } from "../hubDb";
import { HubSetupError } from "../types";
import {
  GscAiRepository,
  type AiDayRow,
  type AiPageDayRow,
  type GscAiSearchType,
} from "./GscAiRepository";

// Seenly growth hub, Index (fork feature, see FORK-CHANGES.md): copies
// Search Console's generativeAi scope (AI Overviews and AI Mode under web,
// webMultimodal and discover) into the hub, through the project's existing
// Search Console connection. Each run re-reads the site totals for the
// whole window and the per-page rows of the last days (Google keeps
// revising them), and backfills one older stretch of page rows until it
// reaches the first day with AI impressions.

// Search Console keeps 16 months.
const WINDOW_DAYS = 486;
const RECENT_DAYS = 10;
const BACKFILL_DAYS = 60;
// Rows read per page-level request range, per search type.
const MAX_PAGE_ROWS = 50_000;

export type GscAiState = {
  /** Oldest day whose page rows are stored. */
  pagesFrom?: string;
  /** Newest day the last run read page rows for. */
  pagesThrough?: string;
};

const later = (a: string, b: string) => (a > b ? a : b);
const earlier = (a: string, b: string) => (a < b ? a : b);

/** Search Console failures as messages the owner can act on. */
export function gscSetupError(error: unknown): Error {
  if (error instanceof GscNotConnectedError) {
    return new HubSetupError("Connect Search Console first.");
  }
  if (isExpectedGrantFailure(error)) {
    return new HubSetupError(
      "Search Console refused access. Reconnect it on the Integrations page.",
    );
  }
  if (error instanceof GscApiError && error.status === 429) {
    return new HubSetupError(
      "Search Console's rate limit. The next run retries.",
    );
  }
  return error instanceof Error ? error : new Error(String(error));
}

function addDays(day: string, days: number): string {
  return utcDay(new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000));
}

async function query(
  projectId: string,
  searchType: GscAiSearchType,
  range: { start: string; end: string },
  dimensions: ("date" | "page")[],
  cap: number,
) {
  const rows = [];
  for (let startRow = 0; startRow < cap; startRow += GSC_API_MAX_ROW_LIMIT) {
    const result = await GscService.getPerformance({
      projectId,
      startDate: range.start,
      endDate: range.end,
      dimensions,
      type: searchType,
      scope: "generativeAi",
      dataState: "all",
      rowLimit: GSC_API_MAX_ROW_LIMIT,
      startRow,
    });
    rows.push(...result.rows);
    if (result.rows.length < GSC_API_MAX_ROW_LIMIT) break;
  }
  return rows;
}

/** Google's page rows summed per (day, path). Pages on other hosts (a
 *  domain property covers subdomains) are left out: paths are the join key
 *  and would collide with the site's own. */
function pageRowsByPath(
  rows: { keys?: string[]; clicks: number; impressions: number }[],
  domain: string | null,
): AiPageDayRow[] {
  const site = normalizeHost(domain);
  const byKey = new Map<string, AiPageDayRow>();
  for (const row of rows) {
    const [date, url] = row.keys ?? [];
    if (!date || !url) continue;
    let host: string | null = null;
    try {
      host = normalizeHost(new URL(url).hostname);
    } catch {
      continue;
    }
    const path = normalizePath(url);
    if (!path || (site && host !== site)) continue;
    const key = `${date}|${path}`;
    const known = byKey.get(key);
    byKey.set(key, {
      date,
      path,
      clicks: (known?.clicks ?? 0) + row.clicks,
      impressions: (known?.impressions ?? 0) + row.impressions,
    });
  }
  return [...byKey.values()];
}

export async function syncGscAi(input: {
  project: { id: string; domain: string | null };
  state: GscAiState | null;
  now: Date;
}) {
  const { project, now } = input;
  const end = utcDay(now);
  const window = { start: utcDaysBefore(now, WINDOW_DAYS), end };
  let rowsWritten = 0;
  let firstDay: string | null = null;
  let newest: string | null = null;
  const totalsByType = new Map<GscAiSearchType, AiDayRow[]>();

  try {
    for (const searchType of GSC_AI_SEARCH_TYPES) {
      const rows = await query(
        project.id,
        searchType,
        window,
        ["date"],
        GSC_API_MAX_ROW_LIMIT,
      );
      const totals = rows.flatMap((row) => {
        const date = row.keys?.[0];
        return date
          ? [{ date, clicks: row.clicks, impressions: row.impressions }]
          : [];
      });
      totalsByType.set(searchType, totals);
      for (const row of totals) {
        if (row.impressions > 0 && (!firstDay || row.date < firstDay)) {
          firstDay = row.date;
        }
        if (!newest || row.date > newest) newest = row.date;
      }
    }

    // Page rows: the recent days every run (back to the last run's newest
    // day after a pause), plus one older stretch until the first day with
    // AI impressions is covered.
    const lastThrough = input.state?.pagesThrough;
    const recent = {
      start: lastThrough
        ? later(
            earlier(addDays(end, -(RECENT_DAYS - 1)), addDays(lastThrough, -2)),
            addDays(end, -(BACKFILL_DAYS - 1)),
          )
        : addDays(end, -(RECENT_DAYS - 1)),
      end,
    };
    const pagesFrom = input.state?.pagesFrom ?? recent.start;
    const floor = firstDay ?? recent.start;
    const backfill =
      pagesFrom > floor
        ? {
            start: later(addDays(pagesFrom, -BACKFILL_DAYS), floor),
            end: addDays(pagesFrom, -1),
          }
        : null;
    const ranges = backfill ? [recent, backfill] : [recent];

    for (const searchType of GSC_AI_SEARCH_TYPES) {
      const pages = [];
      for (const range of ranges) {
        const rows = await query(
          project.id,
          searchType,
          range,
          ["date", "page"],
          MAX_PAGE_ROWS,
        );
        pages.push({ range, rows: pageRowsByPath(rows, project.domain) });
      }
      const totals = totalsByType.get(searchType) ?? [];
      await GscAiRepository.replaceDays({
        projectId: project.id,
        searchType,
        totals: { range: window, rows: totals },
        pages,
      });
      rowsWritten +=
        totals.length + pages.reduce((sum, part) => sum + part.rows.length, 0);
    }

    const last28 = utcDaysBefore(now, 28);
    let impressions = 0;
    let clicks = 0;
    for (const rows of totalsByType.values()) {
      for (const row of rows) {
        if (row.date < last28) continue;
        impressions += row.impressions;
        clicks += row.clicks;
      }
    }
    return {
      rowsWritten,
      dataThrough: newest,
      state: {
        pagesFrom: earlier(backfill?.start ?? pagesFrom, recent.start),
        pagesThrough: end,
      } satisfies GscAiState,
      message:
        impressions > 0
          ? `Last 28 days: ${impressions.toLocaleString("en-US")} AI impressions, ${clicks.toLocaleString("en-US")} clicks`
          : "No AI search impressions in the last 28 days",
    };
  } catch (error) {
    throw gscSetupError(error);
  }
}
