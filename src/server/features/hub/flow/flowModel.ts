import type { CrawlerKind } from "@/types/schemas/hub-crawlers";
import {
  FLOW_CHANNELS,
  FLOW_CHANNEL_LABELS,
  type FlowChannel,
  type FlowGroup,
  type FlowStepId,
} from "@/types/schemas/hub-flow";

// Seenly growth hub, Flow (fork feature, see FORK-CHANGES.md): turns each
// area's numbers for a range and the one before it into the eight steps
// from being found to paying: the number, what moves on to the next step,
// the sources and their freshness, and, when a step has nothing, why and
// how to fix it. The types and helpers the steps (flowSteps.ts) share.

/** A source as the flow needs it: a hub connector, or a connection the
 *  app already has (Search Console, Bing, PostHog). */
export type FlowSourceState = {
  id: string;
  label: string;
  /** Switched on, or the connection exists. */
  enabled: boolean;
  /** Where to connect or fix it: its Integrations anchor (a hub
   *  connector's row is "#source-<id>"). */
  href: string;
  needs: { message: string; href: string | null }[];
  lastSuccessAt: string | null;
  dataThrough: string | null;
  lastRun: { status: string; message: string | null } | null;
};

export type FlowSourceKey =
  | "cloudflare"
  | "sitemap"
  | "url_inspection"
  | "search_console"
  | "bing"
  | "bing_index"
  | "gsc_ai"
  | "posthog"
  | "app_store"
  | "google_play"
  | "paddle"
  | "revenuecat";

export type FlowEmpty = { reason: string; fix: string; href: string | null };

export type ChannelCounts = Record<FlowChannel, number>;

export type StoreNumbers = {
  id: "app_store" | "google_play";
  pageViews: number | null;
  downloads: number | null;
};

/** One range's numbers, site-wide or for one page. */
export type FlowPeriod = {
  crawl: {
    /** Site pages (sitemap or visited) any crawler read. */
    pages: number;
    searchPages: number;
    aiPages: number;
    requests: Record<CrawlerKind, number>;
  };
  search: {
    googleImpressions: number;
    googleClicks: number;
    bingImpressions: number;
    bingClicks: number;
    aiImpressions: number;
  };
  visits: ChannelCounts;
  clicks: ChannelCounts;
  /** "unknown" holds the signups no click is credited for. */
  signups: ChannelCounts;
  stores: StoreNumbers[];
  revenue: {
    newTrials: number;
    newSubscriptions: number;
    /** At the range's last day; null when the provider does not say. */
    activeSubscriptions: number | null;
    revenue: { currency: string; amount: number }[];
  };
};

/** Index state today (it has no history worth a change arrow). */
export type FlowIndex = {
  sitemapPages: number;
  googleIndexed: number;
  bingIndexed: number;
  notInspected: number;
  /** Google-indexed pages with search impressions in the range. */
  indexedShown: number;
  /** One page's Google reason, when it is not indexed. */
  googleReason: string | null;
};

export type ClickBasis =
  | { kind: "click_id" }
  | { kind: "key_events"; events: string[] }
  | { kind: "none"; empty: FlowEmpty };

export type FlowInput = {
  scope: "site" | "page";
  sources: Record<FlowSourceKey, FlowSourceState>;
  current: FlowPeriod;
  previous: FlowPeriod;
  index: FlowIndex;
  clicks: ClickBasis;
  /** account_created rows ever stored. */
  signupsEver: number;
  /** Billing sources that read their sandbox, by name. */
  sandboxed: string[];
};

export type FlowMetric = {
  key: string;
  label: string;
  value: number | null;
  previous: number | null;
  /** A 0..1 share, or an amount in the currency's minor units. */
  format?: "share" | "money";
  currency?: string;
};

export type FlowStep = {
  id: FlowStepId;
  label: string;
  unit: string;
  value: number | null;
  previous: number | null;
  metrics: FlowMetric[];
  byChannel: {
    current: Record<FlowGroup, number>;
    previous: Record<FlowGroup, number>;
  } | null;
  /** The share that moves on to the next step, and what it is a share of. */
  toNext: {
    share: number | null;
    previous: number | null;
    label: string;
  } | null;
  sources: {
    id: string;
    label: string;
    connected: boolean;
    lastSuccessAt: string | null;
    dataThrough: string | null;
    failing: boolean;
  }[];
  empty: FlowEmpty | null;
  notes: string[];
  testData: boolean;
  /** The previous range starts before a source's first stored day, so
   *  the change reads high. */
  partial: boolean;
  /** Counted from a stand-in (PostHog key events for clicks). */
  fallback: boolean;
};

/** part / whole, or null when there is no whole to share. */
export function share(part: number, whole: number): number | null {
  return whole > 0 ? part / whole : null;
}

export const sum = (values: Iterable<number>) => {
  let total = 0;
  for (const value of values) total += value;
  return total;
};

export function emptyChannels(): ChannelCounts {
  return {
    ai: 0,
    google: 0,
    bing: 0,
    other_search: 0,
    direct: 0,
    referral_social: 0,
    other: 0,
    unknown: 0,
  };
}

const GROUP_OF: Record<FlowChannel, FlowGroup> = {
  ai: "ai",
  google: "google",
  bing: "bing",
  direct: "direct",
  other_search: "other",
  referral_social: "other",
  other: "other",
  unknown: "other",
};

export function groups(counts: ChannelCounts): Record<FlowGroup, number> {
  const out: Record<FlowGroup, number> = {
    ai: 0,
    google: 0,
    bing: 0,
    direct: 0,
    other: 0,
  };
  for (const channel of FLOW_CHANNELS) {
    out[GROUP_OF[channel]] += counts[channel];
  }
  return out;
}

export const searchVisits = (visits: ChannelCounts) =>
  visits.google + visits.bing + visits.other_search;

/** What keeps a source from giving numbers: not connected, a missing
 *  setting, or no successful run yet. Null when it has synced. */
export function sourceGap(source: FlowSourceState): FlowEmpty | null {
  if (!source.enabled) {
    return {
      reason: `${source.label} is not connected.`,
      fix: `Connect ${source.label}`,
      href: source.href,
    };
  }
  const need = source.needs[0];
  if (need) {
    return {
      reason: `${source.label}: ${need.message}`,
      fix: need.message,
      href: need.href ?? source.href,
    };
  }
  if (source.lastSuccessAt) return null;
  const failed =
    source.lastRun?.status === "error" ? source.lastRun.message : null;
  return failed
    ? {
        reason: `${source.label}: ${failed}`,
        fix: `Fix it, then press Refresh now on ${source.label}`,
        href: source.href,
      }
    : {
        reason: `${source.label} has not synced yet.`,
        fix: `Wait for its first run, or press Refresh now on ${source.label}`,
        href: source.href,
      };
}

const NO_CLICK_ID: FlowEmpty = {
  reason: "No site event carries a click_id yet, and no key events are picked.",
  fix: "Set up click attribution",
  href: "#attribution",
};

/** Clicks are site events carrying click_id; with none ever stored, the
 *  project's PostHog key events stand in, labelled as a fallback. */
export function clickBasis(input: {
  posthog: FlowSourceState;
  clicksEver: number;
  keyEvents: readonly string[];
}): ClickBasis {
  const gap = sourceGap(input.posthog);
  if (gap) return { kind: "none", empty: gap };
  if (input.clicksEver > 0) return { kind: "click_id" };
  if (input.keyEvents.length > 0) {
    return { kind: "key_events", events: [...input.keyEvents] };
  }
  return { kind: "none", empty: NO_CLICK_ID };
}

function freshness(states: FlowSourceState[]): FlowStep["sources"] {
  return states.map((state) => ({
    id: state.id,
    label: state.label,
    connected: state.enabled && state.needs.length === 0,
    lastSuccessAt: state.lastSuccessAt,
    dataThrough: state.dataThrough,
    failing: state.lastRun?.status === "error",
  }));
}

/** Notes for a step's optional sources that give nothing. */
export function gapNotes(states: FlowSourceState[]): string[] {
  return states.flatMap((state) => {
    const gap = sourceGap(state);
    return gap ? [gap.reason] : [];
  });
}

export function channelMetrics(
  current: ChannelCounts,
  previous: ChannelCounts,
): FlowMetric[] {
  return FLOW_CHANNELS.map((channel) => ({
    key: channel,
    label: FLOW_CHANNEL_LABELS[channel],
    value: current[channel],
    previous: previous[channel],
  }));
}

export const metric = (
  key: string,
  label: string,
  pick: (period: FlowPeriod) => number | null,
  input: FlowInput,
): FlowMetric => ({
  key,
  label,
  value: pick(input.current),
  previous: pick(input.previous),
});

type StepBase = Omit<
  FlowStep,
  "sources" | "testData" | "notes" | "partial" | "fallback"
> & {
  states: FlowSourceState[];
  notes?: string[];
  testData?: boolean;
  fallback?: boolean;
};

/** Empty steps carry no numbers, so nothing reads as a real zero. */
export function step(base: StepBase): FlowStep {
  const {
    states,
    notes = [],
    testData = false,
    fallback = false,
    ...rest
  } = base;
  const blank = rest.empty !== null;
  return {
    ...rest,
    value: blank ? null : rest.value,
    previous: blank ? null : rest.previous,
    metrics: blank ? [] : rest.metrics,
    byChannel: blank ? null : rest.byChannel,
    toNext:
      blank && rest.toNext
        ? { ...rest.toNext, share: null, previous: null }
        : rest.toNext,
    sources: freshness(states),
    notes,
    testData,
    partial: false,
    fallback: blank ? false : fallback,
  };
}

/** Each source's first stored day, when the previous range starts before
 *  it: that range is only partly covered, so its change reads high. */
export type FlowPartial = Partial<
  Record<"crawls" | "google" | "bing" | "visits", string>
>;

const PARTIAL_LABELS: Record<keyof FlowPartial, string> = {
  crawls: "Crawler data",
  google: "Search Console data",
  bing: "Bing data",
  visits: "Visit data",
};

const PARTIAL_STEPS: Partial<Record<FlowStepId, (keyof FlowPartial)[]>> = {
  found: ["crawls"],
  shown: ["google", "bing"],
  visited: ["visits"],
  clicked: ["visits"],
  signed_up: ["visits"],
};

export function withPartialNotes(
  steps: FlowStep[],
  partial: FlowPartial,
): FlowStep[] {
  return steps.map((entry) => {
    const notes = (PARTIAL_STEPS[entry.id] ?? []).flatMap((key) => {
      const day = partial[key];
      return day && entry.empty === null
        ? [
            `${PARTIAL_LABELS[key]} starts on ${day}: the previous range is only partly covered.`,
          ]
        : [];
    });
    return notes.length > 0
      ? { ...entry, notes: [...entry.notes, ...notes], partial: true }
      : entry;
  });
}
