import { sort } from "remeda";
import type { GoogleState, NotMeantToRank } from "../index/pageStatus";

// Seenly growth hub, Flow (fork feature, see FORK-CHANGES.md): the site
// flow's top pages, each with its own flow (crawler requests, Google's
// index state, search impressions, and the sessions that landed on it
// with their clicks and signups). Tallied in the same pass that counts the
// current range, so a page's numbers add up to the site's.

const TOP_PAGES = 10;

export type FlowPageCounts = {
  crawls: number;
  /** Google's, up to its newest final day, as Discovery's table counts. */
  impressions: number;
  visits: number;
  clicks: number;
  signups: number;
};

export type FlowPageTally = Map<string, FlowPageCounts>;

export type FlowPage = FlowPageCounts & {
  path: string;
  /** Null when URL Inspection does not know the page. */
  google: GoogleState | null;
  googleReason: string | null;
  notMeantToRank: NotMeantToRank | null;
};

/** Adds to a page's count; a null tally (one page's flow, or the previous
 *  range) keeps nothing. */
export function tallyPage(
  tally: FlowPageTally | null,
  path: string | null | undefined,
  key: keyof FlowPageCounts,
  value: number,
) {
  if (!tally || !path || value === 0) return;
  const entry = tally.get(path) ?? {
    crawls: 0,
    impressions: 0,
    visits: 0,
    clicks: 0,
    signups: 0,
  };
  entry[key] += value;
  tally.set(path, entry);
}

type IndexState = {
  path: string;
  google: GoogleState;
  notMeantToRank: NotMeantToRank | null;
  reason: { label: string } | null;
};

/** The pages with the most visits (then clicks, impressions, crawls). */
export function topPages(
  tally: FlowPageTally,
  index: readonly IndexState[],
): FlowPage[] {
  const states = new Map(index.map((page) => [page.path, page]));
  const ranked = sort(
    [...tally],
    ([pathA, a], [pathB, b]) =>
      b.visits - a.visits ||
      b.clicks - a.clicks ||
      b.impressions - a.impressions ||
      b.crawls - a.crawls ||
      pathA.localeCompare(pathB),
  );
  return ranked.slice(0, TOP_PAGES).map(([path, counts]) => {
    const state = states.get(path);
    return {
      path,
      ...counts,
      google: state?.google ?? null,
      googleReason: state?.reason?.label ?? null,
      notMeantToRank: state?.notMeantToRank ?? null,
    };
  });
}
