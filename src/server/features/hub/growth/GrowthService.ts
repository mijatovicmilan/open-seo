import { z } from "zod";
import { getActivePosthogSource } from "@/server/features/posthog/services/posthogSource";
import { runHogql } from "@/server/lib/posthogClient";
import { normalizeHost } from "@/shared/hubPath";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { activitySnapshot, type WebEvent } from "@/types/schemas/growth";
import { HubSetupError } from "../types";
import { addDays } from "../hubDb";
import { zonedDay } from "../traffic/zonedDays";
import { setupError } from "../traffic/trafficSync";
import { HOGQL_ROW_CAP } from "../traffic/trafficQueries";
import { measureJourney } from "./website";

type Project = { id: string; domain: string | null };

const sessionEvents = `SELECT toString($session_id), event FROM events
 WHERE {filters}
 AND timestamp >= toDateTime({start}) AND timestamp < toDateTime({end})
 AND event IN {events}
 AND properties.$host IN {hosts}
 AND $session_id IS NOT NULL AND $session_id != ''
 ORDER BY timestamp, uuid
 LIMIT ${HOGQL_ROW_CAP}`;

async function journey(project: Project, days: number, steps: WebEvent[]) {
  const source = await getActivePosthogSource(project.id);
  const host = normalizeHost(project.domain);
  if (!host || !source?.credential)
    throw new HubSetupError(
      "Connect PostHog and set the project website first.",
    );
  const end = addDays(zonedDay(new Date(), source.timeZone), 1);
  const result = await runHogql({
    credential: source.credential,
    projectId: source.posthogProjectId,
    query: sessionEvents,
    values: {
      start: addDays(end, -days),
      end,
      events: [...new Set(steps)],
      hosts: [host, "www." + host],
    },
  }).catch(setupError);
  if (result.rows.length >= HOGQL_ROW_CAP)
    throw new HubSetupError(
      "Too many events for a complete count. Try a shorter period or a more specific first step.",
    );
  const rows = z
    .array(z.tuple([z.string().min(1), z.string()]))
    .parse(result.rows);
  return measureJourney(steps, rows);
}

// Local opt-in only. Neither the target nor the method comes from the client.
// Match a specific authorized project as well as the domain (which is editable).
async function activity(project: Project, days: 7 | 30 | 90) {
  if (
    normalizeHost(project.domain) !== "weightracker.app" ||
    (await getOptionalEnvValue("AUTH_MODE")) !== "local_noauth" ||
    (await getOptionalEnvValue("SEENLY_WT_PROJECT_ID")) !== project.id
  )
    return null;
  const token = await getOptionalEnvValue("SEENLY_WT_ACTIVITY_TOKEN");
  if (!token) return null;
  try {
    const response = await fetch(
      `https://api.weightracker.app/internal/operations-summary?days=${days}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        // Workers allow only "follow" or "manual"; a redirect is not ok.
        redirect: "manual",
        signal: AbortSignal.timeout(12000),
      },
    );
    if (!response.ok) throw new Error();
    const snapshot = activitySnapshot.parse(await response.json());
    if (snapshot.periodDays !== days) throw new Error();
    return snapshot;
  } catch {
    throw new HubSetupError(
      "Weight Tracker activity is unavailable. Check the connection or import an aggregate report.",
    );
  }
}

export const GrowthService = { journey, activity };
