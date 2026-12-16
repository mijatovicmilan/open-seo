// Seenly growth hub (fork feature, see FORK-CHANGES.md): the words and
// anchors every screen uses for a source's state, free of queries so the
// pure models (overview, flow) can use them.

/** A source's row in the Sources list: the dashboard and the hub screens
 *  link to "#source-<id>" to land on the source they name. */
export const sourceAnchor = (id: string) => `source-${id}`;

const HOUR = 3_600_000;
/** How old the last successful run may be before a source reads stale:
 *  a few missed runs, so one slow hour is not flagged. */
const STALE_AFTER: Record<string, number> = {
  "Through the day": 2 * HOUR,
  Hourly: 6 * HOUR,
  Daily: 48 * HOUR,
};

/** No successful run for a few of its cadence's runs. */
export function isStale(
  lastSuccessAt: string | null,
  cadence: string,
  now = Date.now(),
): boolean {
  const limit = STALE_AFTER[cadence];
  if (!lastSuccessAt || limit === undefined) return false;
  return now - new Date(lastSuccessAt).getTime() > limit;
}

/** How every screen marks numbers from a billing source's sandbox. */
export const SANDBOX_LABEL = "Sandbox · test data";
export const SANDBOX_TITLE =
  "The billing source reads its sandbox: these are test numbers, not real payments.";
