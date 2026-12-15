import { z } from "zod";
import { getActivePosthogSource } from "@/server/features/posthog/services/posthogSource";
import { mapPosthogError } from "@/server/features/posthog/services/posthogErrorMap";
import { Ga4ReportError } from "@/server/lib/ga4Errors";
import { runHogql, type PosthogCredential } from "@/server/lib/posthogClient";
import { normalizePath } from "@/shared/hubPath";
import { HubSetupError, type HubRunContext, type HubRunResult } from "../types";
import { NO_CLICK_PREFIX } from "./attribution";
import {
  CLICKS_QUERY,
  HOGQL_ROW_CAP,
  SESSIONS_QUERY,
  SIGNUPS_QUERY,
} from "./trafficQueries";
import {
  TrafficRepository,
  type CtaClickRow,
  type SignupRow,
} from "./TrafficRepository";
import { classifyVisit, foldTrafficRows, onProjectHost } from "./trafficRows";
import { addDays, zonedDay } from "./zonedDays";

// Seenly growth hub, Traffic (fork feature, see FORK-CHANGES.md): the
// posthog_traffic connector's run. Reads the project's PostHog analytics
// source over HogQL (never writes to PostHog): sessions per landing page
// and channel, the first cta_clicked per click_id and the first
// account_created per click_id. The first run reads 90 days; later runs
// re-read the last 3 days (sessions that span midnight, late events) and
// whatever a pause left out.

const BACKFILL_DAYS = 90;
const REREAD_DAYS = 3;
/** Days per HogQL read, so a busy site stays under the row cap. */
const WINDOW_DAYS = 30;

const stateSchema = z.object({ through: z.string().optional() }).catch({});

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
  num,
]);
const signupRow = z.tuple([z.string(), z.string(), z.string()]);

type Window = { start: string; end: string };

/** `start`..`end` (inclusive days) in windows of WINDOW_DAYS. */
function windows(start: string, end: string): Window[] {
  const out: Window[] = [];
  for (let from = start; from <= end; from = addDays(from, WINDOW_DAYS)) {
    const to = addDays(from, WINDOW_DAYS - 1);
    out.push({ start: from, end: to < end ? to : end });
  }
  return out;
}

/** PostHog's failures as messages the owner can act on. */
function setupError(error: unknown): never {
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

function toSignup([clickId, person, createdAt]: z.infer<
  typeof signupRow
>): SignupRow | null {
  const id = clickId || (person ? `${NO_CLICK_PREFIX}${person}` : "");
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
  const through = stateSchema.parse(ctx.state).through;
  const reread = through ? addDays(through, -(REREAD_DAYS - 1)) : earliest;
  const start = reread > earliest ? reread : earliest;

  let sessions = 0;
  let rowsWritten = 0;
  let clicks = 0;
  let clicksWithoutId = 0;
  let signups = 0;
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
    const signupRows = await read(
      { ...input, query: SIGNUPS_QUERY },
      signupRow,
    );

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
    const accounts = signupRows.map(toSignup).filter((row) => row !== null);

    await TrafficRepository.replaceTraffic(
      project.id,
      window.start,
      window.end,
      traffic,
    );
    await TrafficRepository.upsertClicks(project.id, ctaClicks);
    await TrafficRepository.upsertSignups(project.id, accounts);

    for (const row of traffic) {
      sessions += row.sessions;
      if (!newest || row.date > newest) newest = row.date;
    }
    rowsWritten += traffic.length + ctaClicks.length + accounts.length;
    clicks += ctaClicks.length;
    clicksWithoutId += clickRows
      .filter(([clickId]) => !clickId)
      .reduce((total, row) => total + row[9], 0);
    signups += accounts.length;
  }
  await ctx.saveState({ through: today });

  const days = (Date.parse(today) - Date.parse(start)) / 86_400_000 + 1;
  const parts = [
    `${sessions} sessions over ${days} days`,
    `${clicks} CTA clicks`,
    `${signups} signups`,
  ];
  if (clicksWithoutId > 0) {
    parts.push(`${clicksWithoutId} cta_clicked events carry no click_id`);
  }
  return { rowsWritten, dataThrough: newest, message: parts.join(", ") };
}
