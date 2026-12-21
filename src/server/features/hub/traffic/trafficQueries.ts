import { BOT_BURST_SESSIONS } from "@/server/features/posthog/services/posthogQueries";
import { TRAFFIC_OPERATORS } from "@/shared/trafficOperators";

// Seenly growth hub, Traffic (fork feature, see FORK-CHANGES.md): the HogQL
// the posthog_traffic connector reads. Reads only. Days are in the PostHog
// project's time zone, as PostHog reports them. `{filters}` applies the
// project's test-account filter; sessions a crawler opened in one burst
// (BOT_BURST_SESSIONS) are left out of the visit counts.

/** More rows than this from one query means the range must be split. */
export const HOGQL_ROW_CAP = 10_000;

const SESSION_WINDOW = `{filters}
    AND timestamp >= toDateTime({start}) - INTERVAL 1 DAY
    AND timestamp < toDateTime({end}) + INTERVAL 2 DAY
    AND $session_id NOT IN (${BOT_BURST_SESSIONS})`;

/** Sessions that started from `start` to `end` (inclusive days), grouped
 *  by their day, landing page, channel, referrer and utm_source. */
export const SESSIONS_QUERY = `SELECT
  toString(day) AS date,
  host,
  landing,
  channel,
  referring_domain,
  utm_source,
  count() AS sessions,
  uniqExact(visitor) AS visitors
FROM (
  SELECT
    $session_id AS session_id,
    any(distinct_id) AS visitor,
    any(session.$entry_hostname) AS host,
    any(session.$entry_pathname) AS landing,
    any(session.$channel_type) AS channel,
    any(session.$entry_referring_domain) AS referring_domain,
    any(session.$entry_utm_source) AS utm_source,
    toDate(min(timestamp)) AS day
  FROM events
  WHERE ${SESSION_WINDOW}
    AND event = '$pageview'
    AND $session_id IS NOT NULL AND $session_id != ''
  GROUP BY session_id
  HAVING day >= toDate({start}) AND day <= toDate({end})
)
GROUP BY date, host, landing, channel, referring_domain, utm_source
LIMIT ${HOGQL_ROW_CAP}`;

const EVENT_WINDOW = `{filters}
    AND timestamp >= toDateTime({start})
    AND timestamp < toDateTime({end}) + INTERVAL 1 DAY`;

const CLICK_ID = "ifNull(toString(properties.click_id), '')";

/** argMin skips NULLs, which would mix values from different clicks:
 *  every column is a string, "" for none. */
const first = (expr: string) =>
  `argMin(ifNull(toString(${expr}), ''), timestamp)`;

/** The click per click_id in the range: the first site event that carries
 *  a click_id property, whatever its name (cta_clicked on one site,
 *  website_web_app_clicked on another), with the page it was on and its
 *  session's landing page and entry channel. account_created carries the
 *  same click_id but is the signup, not the click. */
export const CLICKS_QUERY = `SELECT
  ${CLICK_ID} AS click_id,
  min(timestamp) AS clicked_at,
  ${first("properties.$host")} AS host,
  ${first("coalesce(properties.$pathname, properties.$current_url)")} AS path,
  ${first("properties.placement")} AS placement,
  ${first("session.$entry_pathname")} AS landing,
  ${first("session.$channel_type")} AS channel,
  ${first("session.$entry_referring_domain")} AS referring_domain,
  ${first("session.$entry_utm_source")} AS utm_source
FROM events
WHERE ${EVENT_WINDOW}
  AND event != 'account_created'
  AND ${CLICK_ID} != ''
GROUP BY click_id
LIMIT ${HOGQL_ROW_CAP}`;

/** The first account_created per click_id in the range. Its distinct_id is
 *  the project's pseudonymous analytics subject id, never a user id:
 *  accounts without a click_id are grouped per subject instead, so each
 *  still counts once. */
export const SIGNUPS_QUERY = `SELECT
  ${CLICK_ID} AS click_id,
  if(${CLICK_ID} = '', distinct_id, '') AS subject,
  min(timestamp) AS created_at
FROM events
WHERE ${EVENT_WINDOW}
  AND event = 'account_created'
GROUP BY click_id, subject
LIMIT ${HOGQL_ROW_CAP}`;

/** The project's key events from `start` to `end` (exclusive day), split
 *  into the range before `middle` and the one from it, per session landing
 *  page and entry channel. The Flow's stand-in for clicks while no site
 *  event carries click_id. */
export const KEY_EVENTS_QUERY = `SELECT
  if(timestamp >= toDateTime({middle}), 'current', 'previous') AS period,
  ifNull(toString(session.$entry_hostname), '') AS host,
  ifNull(toString(session.$entry_pathname), '') AS landing,
  ifNull(toString(session.$channel_type), '') AS channel,
  ifNull(toString(session.$entry_referring_domain), '') AS referring_domain,
  ifNull(toString(session.$entry_utm_source), '') AS utm_source,
  count() AS events
FROM events
WHERE {filters}
  AND timestamp >= toDateTime({start})
  AND timestamp < toDateTime({end})
  AND event IN {key_events}
GROUP BY period, host, landing, channel, referring_domain, utm_source
LIMIT ${HOGQL_ROW_CAP}`;

/** The session's value of a property on its first page view ("" for
 *  none, so argMin never skips to a later event's value). */
const entry = (expr: string) =>
  `argMin(ifNull(toString(${expr}), ''), timestamp)`;

/** A HogQL array of registry strings (hosts, utm_source values: letters,
 *  digits, dots and dashes only, so they need no escaping). */
function hogqlList(values: readonly string[]): string {
  const safe = values.filter((value) => /^[a-z0-9.-]+$/.test(value));
  return `[${safe.map((value) => `'${value}'`).join(", ")}]`;
}

const AI_HOSTS = hogqlList(
  TRAFFIC_OPERATORS.flatMap((operator) => operator.aiReferrers),
);
const AI_UTM = hogqlList(
  TRAFFIC_OPERATORS.flatMap((operator) => operator.utmSources),
);

/** Sessions and visitors that started from `start` to `end` (inclusive
 *  days), per day, entry host, channel and one dimension at a time: the
 *  country, device type, browser and OS of the session's first page view,
 *  and its entry referring domain and utm_source. The channel comes as
 *  classifyVisit reads it: PostHog's $channel_type, plus the referrer and
 *  utm_source only when they could name an AI assistant (anything else
 *  would multiply the rows without changing the channel). One row per
 *  (day, host, channel, dimension, value). */
export const DIMS_QUERY = `SELECT
  toString(day) AS date,
  host,
  channel,
  if(
    arrayExists(h -> lower(referrer) = h OR endsWith(lower(referrer), concat('.', h)), ${AI_HOSTS}),
    referrer,
    ''
  ) AS ai_referrer,
  if(has(${AI_UTM}, lower(trim(utm_source))), utm_source, '') AS ai_utm,
  dim.1 AS dimension,
  dim.2 AS value,
  count() AS sessions,
  uniqExact(visitor) AS visitors
FROM (
  SELECT
    $session_id AS session_id,
    any(distinct_id) AS visitor,
    ${entry("session.$channel_type")} AS channel,
    ${entry("properties.$host")} AS host,
    ${entry("properties.$geoip_country_code")} AS country,
    ${entry("properties.$device_type")} AS device,
    ${entry("properties.$browser")} AS browser,
    ${entry("properties.$os")} AS os,
    ${entry("session.$entry_referring_domain")} AS referrer,
    ${entry("session.$entry_utm_source")} AS utm_source,
    toDate(min(timestamp)) AS day
  FROM events
  WHERE ${SESSION_WINDOW}
    AND event = '$pageview'
    AND $session_id IS NOT NULL AND $session_id != ''
  GROUP BY session_id
  HAVING day >= toDate({start}) AND day <= toDate({end})
)
ARRAY JOIN [
  ('country', country),
  ('device', device),
  ('browser', browser),
  ('os', os),
  ('referrer', referrer),
  ('utm_source', utm_source)
] AS dim
GROUP BY date, host, channel, ai_referrer, ai_utm, dimension, value
LIMIT ${HOGQL_ROW_CAP}`;
