import { z } from "zod";
import { getActivePosthogSource } from "@/server/features/posthog/services/posthogSource";
import { mapPosthogError } from "@/server/features/posthog/services/posthogErrorMap";
import { Ga4ReportError } from "@/server/lib/ga4Errors";
import { runHogql, type PosthogCredential } from "@/server/lib/posthogClient";
import { normalizePath } from "@/shared/hubPath";
import { HubSetupError, type HubRunContext, type HubRunResult } from "../types";
import { NO_CLICK_PREFIX } from "./attribution";
import { BreakdownsRepository } from "../breakdowns/BreakdownsRepository";
import {
  CLICKS_QUERY,
  DIMS_QUERY,
  HOGQL_ROW_CAP,
  SESSIONS_QUERY,
  SIGNUPS_QUERY,
} from "./trafficQueries";
import {
  TrafficRepository,
  type CtaClickRow,
  type SignupRow,
} from "./TrafficRepository";
import { foldDimRows } from "./trafficDims";
import { classifyVisit, foldTrafficRows, onProjectHost } from "./trafficRows";
import { addDays } from "../hubDb";
import { zonedDay } from "./zonedDays";
import { formatCount } from "@/shared/format";

// Seenly growth hub, Traffic (fork feature, see FORK-CHANGES.md): the
// posthog_traffic connector's run. Reads the project's PostHog analytics
// source over HogQL (never writes to PostHog): sessions per landing page
// and channel, the first site event per click_id (the click) and the first
// account_created per click_id, and sessions by country, device, browser,
// OS, referrer and utm_source. The first run reads 90 days; later runs
// re-read the last 3 days (sessions that span midnight, late events) and
// whatever a pause left out. The breakdowns keep their own mark, so a
// project synced before they existed gets its 90 days of them too.

const BACKFILL_DAYS = 90;
const REREAD_DAYS = 3;
/** Days per HogQL read, so a busy site stays under the row cap. */
const WINDOW_DAYS = 30;
/** The breakdowns cost a row per distinct value and channel a day (a
 *  hundred countries and referrers on a busy site, times its channels), so
 *  they read fewer days at once. */
const DIMS_WINDOW_DAYS = 5;
/** Bumped when the breakdown rows change shape: a mark from an older
 *  version reads the whole backfill again. 2: rows carry their channel. */
const DIMS_VERSION = 2;

const stateSchema = z
  .object({
    through: z.string().optional(),
    dimsThrough: z.string().optional(),
    dimsVersion: z.number().optional(),
  })
  .catch({});

const text = z.string().nullable();
const num = z.coerce.number();
const sessionRow = z.tuple([
  z.string(),
  text,
  text,
  text,
  text,
  text,
  num,
  num,
]);
const clickRow = z.tuple([
  z.string(),
  z.string(),
  z.string(),
  z.string(),
  z.string(),
  z.string(),
  z.string(),
  z.string(),
  z.string(),
]);
const signupRow = z.tuple([z.string(), z.string(), z.string()]);
const dimRow = z.tuple([
  z.string(),
  text,
  text,
  text,
  text,
  z.string(),
  text,
  num,
  num,
]);

type Window = { start: string; end: string };

/** `start`..`end` (inclusive days) in windows of `size` days. */
function windows(start: string, end: string, size = WINDOW_DAYS): Window[] {
  const out: Window[] = [];
  for (let from = start; from <= end; from = addDays(from, size)) {
    const to = addDays(from, size - 1);
    out.push({ start: from, end: to < end ? to : end });
  }
  return out;
}

/** PostHog's failures as messages the owner can act on. */
export function setupError(error: unknown): never {
  try {
    mapPosthogError(error);
  } catch (mapped) {
    if (mapped instanceof Ga4ReportError) {
      throw new HubSetupError(mapped.message);
    }
    throw mapped;
  }
}

async function read<T>(
  input: {
    credential: PosthogCredential;
    posthogProjectId: string;
    window: Window;
    query: string;
  },
  row: z.ZodType<T>,
): Promise<T[]> {
  const result = await runHogql({
    credential: input.credential,
    projectId: input.posthogProjectId,
    query: input.query,
    values: { start: input.window.start, end: input.window.end },
  }).catch(setupError);
  if (result.rows.length >= HOGQL_ROW_CAP) {
    // A cut-off read would replace stored days with part of them.
    throw new Error(
      `PostHog returned ${HOGQL_ROW_CAP} rows for ${input.window.start}..${input.window.end}, its cap; the read needs a shorter window.`,
    );
  }
  return z.array(row).parse(result.rows);
}

const orNull = (value: string) => value || null;

function toClick(
  row: z.infer<typeof clickRow>,
  domain: string | null,
): CtaClickRow | null {
  const [
    clickId,
    clickedAt,
    host,
    page,
    placement,
    landing,
    channel,
    ref,
    utm,
  ] = row;
  const path = normalizePath(page);
  if (!clickId || !path || !onProjectHost(orNull(host), domain)) return null;
  const visit = classifyVisit({
    channel: orNull(channel),
    referringDomain: orNull(ref),
    utmSource: orNull(utm),
  });
  return {
    clickId,
    clickedAt: new Date(clickedAt).toISOString(),
    path,
    landingPath: normalizePath(landing),
    placement: orNull(placement),
    channel: visit.channel,
    source: visit.source,
  };
}

function toSignup([clickId, subject, createdAt]: z.infer<
  typeof signupRow
>): SignupRow | null {
  const id = clickId || (subject ? `${NO_CLICK_PREFIX}${subject}` : "");
  return id
    ? { clickId: id, createdAt: new Date(createdAt).toISOString() }
    : null;
}

export async function syncPosthogTraffic(
  ctx: HubRunContext<unknown>,
): Promise<HubRunResult> {
  const { project } = ctx;
  const source = await getActivePosthogSource(project.id);
  if (!source?.credential) {
    throw new HubSetupError(
      "Choose PostHog as the analytics source, with a key, first.",
    );
  }
  const today = zonedDay(ctx.now, source.timeZone);
  const earliest = addDays(today, -(BACKFILL_DAYS - 1));
  const state = stateSchema.parse(ctx.state);
  const startAfter = (mark: string | undefined) => {
    const reread = mark ? addDays(mark, -(REREAD_DAYS - 1)) : earliest;
    return reread > earliest ? reread : earliest;
  };
  const start = startAfter(state.through);

  let sessions = 0;
  let rowsWritten = 0;
  let clicks = 0;
  let newest: string | null = null;
  for (const window of windows(start, today)) {
    const input = {
      credential: source.credential,
      posthogProjectId: source.posthogProjectId,
      window,
    };
    const sessionRows = await read(
      { ...input, query: SESSIONS_QUERY },
      sessionRow,
    );
    const clickRows = await read({ ...input, query: CLICKS_QUERY }, clickRow);

    const traffic = foldTrafficRows(
      sessionRows.map(
        ([date, host, landing, channel, referringDomain, utmSource, s, v]) => ({
          date,
          host,
          landing,
          channel,
          referringDomain,
          utmSource,
          sessions: s,
          visitors: v,
        }),
      ),
      project.domain,
    );
    const ctaClicks = clickRows
      .map((row) => toClick(row, project.domain))
      .filter((row) => row !== null);

    await TrafficRepository.replaceTraffic(
      project.id,
      window.start,
      window.end,
      traffic,
    );
    await TrafficRepository.upsertClicks(project.id, ctaClicks);

    for (const row of traffic) {
      sessions += row.sessions;
      if (!newest || row.date > newest) newest = row.date;
    }
    rowsWritten += traffic.length + ctaClicks.length;
    clicks += ctaClicks.length;
  }

  // Signups are few, so every run reads the whole backfill range in one
  // window: a product that sends its accounts late (a backfill with their
  // real dates) still lands, and each account keeps its first date.
  const signupRows = await read(
    {
      credential: source.credential,
      posthogProjectId: source.posthogProjectId,
      window: { start: earliest, end: today },
      query: SIGNUPS_QUERY,
    },
    signupRow,
  );
  const accounts = signupRows.map(toSignup).filter((row) => row !== null);
  await TrafficRepository.upsertSignups(project.id, accounts);
  rowsWritten += accounts.length;
  const signups = accounts.length;

  // The breakdowns are extra: a read that hits the row cap or fails keeps
  // the visits stored above, and the next run reads the dims again from
  // the last window that was stored.
  let dimsThrough =
    state.dimsVersion === DIMS_VERSION ? state.dimsThrough : undefined;
  let dimsSkipped = false;
  try {
    for (const window of windows(
      startAfter(dimsThrough),
      today,
      DIMS_WINDOW_DAYS,
    )) {
      const rows = await read(
        {
          credential: source.credential,
          posthogProjectId: source.posthogProjectId,
          window,
          query: DIMS_QUERY,
        },
        dimRow,
      );
      const dims = foldDimRows(
        rows.map(([date, host, channel, ref, utm, dimension, value, s, v]) => ({
          date,
          host,
          channel,
          referringDomain: ref,
          utmSource: utm,
          dimension,
          value,
          sessions: s,
          visitors: v,
        })),
        project.domain,
      );
      await BreakdownsRepository.replaceTrafficDims(project.id, dims, window);
      rowsWritten += dims.length;
      dimsThrough = window.end;
    }
  } catch (error) {
    if (error instanceof HubSetupError) throw error;
    dimsSkipped = true;
    console.warn(
      `[hub] posthog_traffic breakdowns skipped for project ${project.id}:`,
      error,
    );
  }
  await ctx.saveState({
    through: today,
    dimsThrough,
    dimsVersion: DIMS_VERSION,
  });

  const days = (Date.parse(today) - Date.parse(start)) / 86_400_000 + 1;
  return {
    rowsWritten,
    dataThrough: newest,
    message: `${formatCount(sessions)} sessions over ${formatCount(days)} days, ${formatCount(clicks)} clicks with a click_id, ${formatCount(signups)} signups in ${BACKFILL_DAYS} days${dimsSkipped ? "; country, device and browser breakdowns skipped this run" : ""}`,
  };
}
