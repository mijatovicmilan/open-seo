import { sort } from "remeda";
import { UNKNOWN_CHANNEL } from "@/types/schemas/hub-traffic";

// Seenly growth hub, Traffic (fork feature, see FORK-CHANGES.md): which
// click a signup is credited to. The standard is the click_id property, not
// an event name: the first site event carrying a click_id is the click, and
// the app sends account_created {click_id}; a signup belongs to the click
// of its click_id when that click came at most 7 days before it. Its
// channel is the entry channel of the session the click was in; its page
// is the session's landing page (first-page credit) or the page clicked on
// (last-page credit). Everything else is Unknown, and counted as such.

const DAY_MS = 86_400_000;
const SIGNUP_WINDOW_MS = 7 * DAY_MS;
// Client and server clocks differ: a signup a few seconds "before" its
// click is the same visit.
const CLOCK_SKEW_MS = 5 * 60_000;

/** Stored click_id of an account that carried none, followed by its
 *  pseudonymous analytics subject id (one row per subject), so it still
 *  counts, as Unknown. hub_signups is keyed by click_id; a clean key for
 *  these would need its own column. */
export const NO_CLICK_PREFIX = "no-click:";

export type JoinedSignup = {
  clickId: string;
  createdAt: string;
  /** The click of the same click_id; null when none was seen. */
  clickedAt: string | null;
  path: string | null;
  landingPath: string | null;
  channel: string | null;
};

export type ClickCount = {
  path: string;
  landingPath: string | null;
  channel: string | null;
  clicks: number;
};

export type Credit = "first" | "last";

export type AttributionRow<K extends string | null> = {
  key: K;
  clicks: number;
  signups: number;
};

export type SignupAttribution = {
  signups: number;
  clicks: number;
  /** Signups credited to a website click within the attribution window. */
  matched: number;
  /** Signups whose account carried no click_id. */
  noClickId: number;
  /** Signups with a click_id but no click within 7 days before them. */
  unmatched: number;
  byChannel: AttributionRow<string>[];
  /** Page keys; null is Unknown. */
  byPage: Record<Credit, AttributionRow<string | null>[]>;
};

/** The click a signup is credited to, or null. */
export function creditedClick<T extends JoinedSignup>(signup: T): T | null {
  if (signup.clickedAt === null) return null;
  const gap = Date.parse(signup.createdAt) - Date.parse(signup.clickedAt);
  return gap >= -CLOCK_SKEW_MS && gap <= SIGNUP_WINDOW_MS ? signup : null;
}

function tally<K extends string | null>(
  map: Map<K, AttributionRow<K>>,
  key: K,
  field: "clicks" | "signups",
  amount: number,
) {
  const row = map.get(key) ?? { key, clicks: 0, signups: 0 };
  row[field] += amount;
  map.set(key, row);
}

const sorted = <K extends string | null>(map: Map<K, AttributionRow<K>>) =>
  sort(
    [...map.values()],
    (a, b) => b.signups - a.signups || b.clicks - a.clicks,
  );

/** Signups per entry channel and per page (both credits), next to the CTA
 *  clicks of the same range. */
export function attributeSignups(
  signups: readonly JoinedSignup[],
  clicks: readonly ClickCount[],
): SignupAttribution {
  const byChannel = new Map<string, AttributionRow<string>>();
  const first = new Map<string | null, AttributionRow<string | null>>();
  const last = new Map<string | null, AttributionRow<string | null>>();

  for (const click of clicks) {
    tally(byChannel, click.channel || UNKNOWN_CHANNEL, "clicks", click.clicks);
    tally(first, click.landingPath, "clicks", click.clicks);
    tally(last, click.path, "clicks", click.clicks);
  }

  let noClickId = 0;
  let unmatched = 0;
  for (const signup of signups) {
    const click = creditedClick(signup);
    if (!click) {
      if (signup.clickId.startsWith(NO_CLICK_PREFIX)) noClickId += 1;
      else unmatched += 1;
    }
    tally(byChannel, click?.channel || UNKNOWN_CHANNEL, "signups", 1);
    tally(first, click?.landingPath ?? null, "signups", 1);
    tally(last, click?.path ?? null, "signups", 1);
  }

  return {
    signups: signups.length,
    matched: signups.length - noClickId - unmatched,
    clicks: clicks.reduce((total, click) => total + click.clicks, 0),
    noClickId,
    unmatched,
    byChannel: sorted(byChannel),
    byPage: { first: sorted(first), last: sorted(last) },
  };
}
