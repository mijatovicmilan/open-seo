import { z } from "zod";
import { getActivePosthogSource } from "@/server/features/posthog/services/posthogSource";
import { runHogql } from "@/server/lib/posthogClient";
import { normalizePath } from "@/shared/hubPath";
import { HubSetupError } from "../types";
import { HOGQL_ROW_CAP, KEY_EVENTS_QUERY } from "./trafficQueries";
import { classifyVisit, onProjectHost } from "./trafficRows";
import { setupError } from "./trafficSync";

// Seenly growth hub, Traffic (fork feature, see FORK-CHANGES.md): the
// project's PostHog key events for a range and the one before it, read
// live (nothing stores them). The Flow counts them as clicks, labelled as
// a fallback, while no site event carries click_id. Reads only.

const row = z.tuple([
  z.enum(["current", "previous"]),
  z.string(),
  z.string(),
  z.string(),
  z.string(),
  z.string(),
  z.coerce.number(),
]);

export type KeyEventCount = {
  period: "current" | "previous";
  /** The session's landing page. */
  path: string | null;
  channel: string;
  source: string;
  events: number;
};

const orNull = (value: string) => value || null;

/** Days are the PostHog project's: `start` and `middle` open the previous
 *  and the current range, `end` is the day after the current one. */
export async function readKeyEventCounts(input: {
  projectId: string;
  domain: string | null;
  events: readonly string[];
  start: string;
  middle: string;
  end: string;
}): Promise<KeyEventCount[]> {
  const source = await getActivePosthogSource(input.projectId);
  if (!source?.credential) {
    throw new HubSetupError(
      "Choose PostHog as the analytics source, with a key, first.",
    );
  }
  const result = await runHogql({
    credential: source.credential,
    projectId: source.posthogProjectId,
    query: KEY_EVENTS_QUERY,
    values: {
      start: input.start,
      middle: input.middle,
      end: input.end,
      key_events: [...input.events],
    },
  }).catch(setupError);
  if (result.rows.length >= HOGQL_ROW_CAP) {
    throw new HubSetupError(
      `PostHog returned ${HOGQL_ROW_CAP} key event groups, its cap: pick a shorter range.`,
    );
  }
  return z
    .array(row)
    .parse(result.rows)
    .filter(([, host]) => onProjectHost(orNull(host), input.domain))
    .map(
      ([period, , landing, channel, referringDomain, utmSource, events]) => ({
        period,
        path: normalizePath(landing),
        ...classifyVisit({
          channel: orNull(channel),
          referringDomain: orNull(referringDomain),
          utmSource: orNull(utmSource),
        }),
        events,
      }),
    );
}
