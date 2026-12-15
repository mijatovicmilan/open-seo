// Seenly growth hub, Traffic (fork feature, see FORK-CHANGES.md): the HogQL
// the posthog_traffic connector reads. Reads only. Days are in the PostHog
// project's time zone, as PostHog reports them. `{filters}` applies the
// project's test-account filter.

/** More rows than this from one query means the range must be split. */
export const HOGQL_ROW_CAP = 10_000;

const SESSION_WINDOW = `{filters}
    AND timestamp >= toDateTime({start}) - INTERVAL 1 DAY
    AND timestamp < toDateTime({end}) + INTERVAL 2 DAY`;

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

/** The first cta_clicked per click_id in the range, with the page it was
 *  on and its session's landing page and entry channel. Clicks without a
 *  click_id come back as one row with an empty click_id and their count. */
export const CLICKS_QUERY = `SELECT
  ${CLICK_ID} AS click_id,
  min(timestamp) AS clicked_at,
  ${first("properties.$host")} AS host,
  ${first("coalesce(properties.$pathname, properties.$current_url)")} AS path,
  ${first("properties.placement")} AS placement,
  ${first("session.$entry_pathname")} AS landing,
  ${first("session.$channel_type")} AS channel,
  ${first("session.$entry_referring_domain")} AS referring_domain,
  ${first("session.$entry_utm_source")} AS utm_source,
  count() AS clicks
FROM events
WHERE ${EVENT_WINDOW}
  AND event = 'cta_clicked'
GROUP BY click_id
LIMIT ${HOGQL_ROW_CAP}`;

/** The first account_created per click_id in the range. Accounts without a
 *  click_id are grouped per PostHog person instead (distinct_id), so each
 *  still counts once. */
export const SIGNUPS_QUERY = `SELECT
  ${CLICK_ID} AS click_id,
  if(${CLICK_ID} = '', distinct_id, '') AS person,
  min(timestamp) AS created_at
FROM events
WHERE ${EVENT_WINDOW}
  AND event = 'account_created'
GROUP BY click_id, person
LIMIT ${HOGQL_ROW_CAP}`;
