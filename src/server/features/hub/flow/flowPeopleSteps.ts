import { sort } from "remeda";
import {
  channelMetrics,
  groups,
  metric,
  share,
  sourceGap,
  step,
  sum,
  type ChannelCounts,
  type FlowEmpty,
  type FlowInput,
  type FlowMetric,
  type FlowPeriod,
  type FlowSourceState,
  type FlowStep,
} from "./flowModel";

// Seenly growth hub, Flow (fork feature, see FORK-CHANGES.md): the people
// steps (visited, clicked, signed up, store, paying) of the eight from
// being found to paying; flowSearchSteps.ts has the first three. A page's
// flow follows the sessions that landed on the page; store numbers come
// from the campaigns that name it, and revenue is never per page.

const total = (counts: ChannelCounts) => sum(Object.values(counts));

const byChannel = (
  input: FlowInput,
  pick: (p: FlowPeriod) => ChannelCounts,
) => ({
  current: groups(pick(input.current)),
  previous: groups(pick(input.previous)),
});

const NO_SIGNUPS: FlowEmpty = {
  reason: "The app sends no account_created event yet.",
  fix: "Set up signup attribution",
  href: "#attribution",
};

const NO_STORE: FlowEmpty = {
  reason:
    "No app store connected. Connect App Store Connect or Google Play if the product has an app.",
  fix: "Connect an app store",
  href: "#sources",
};

const NO_BILLING: FlowEmpty = {
  reason: "No billing source connected.",
  fix: "Connect Paddle or RevenueCat",
  href: "#sources",
};

const NOT_PER_PAGE: FlowEmpty = {
  reason: "Revenue is not attributed to pages.",
  fix: "Open the site's flow for revenue",
  href: null,
};

const signupGap = (input: FlowInput) =>
  sourceGap(input.sources.posthog) ??
  (input.signupsEver === 0 ? NO_SIGNUPS : null);

/** Billing sources that are on, and the first reason none gives numbers. */
function billing(input: FlowInput) {
  const on = [input.sources.paddle, input.sources.revenuecat].filter(
    (state) => state.enabled,
  );
  const gaps = on.map(sourceGap);
  const empty =
    input.scope === "page"
      ? NOT_PER_PAGE
      : on.length === 0
        ? NO_BILLING
        : gaps.every((gap) => gap !== null)
          ? gaps[0]
          : null;
  return { empty: empty ?? null };
}

const started = (period: FlowPeriod) =>
  period.revenue.newTrials + period.revenue.newSubscriptions;

function visited(input: FlowInput): FlowStep {
  const { current, previous, clicks } = input;
  const fallback = clicks.kind === "key_events";
  return step({
    id: "visited",
    label: "Visited",
    unit: input.scope === "page" ? "visits that landed on the page" : "visits",
    value: total(current.visits),
    previous: total(previous.visits),
    metrics: channelMetrics(current.visits, previous.visits),
    byChannel: byChannel(input, (p) => p.visits),
    toNext: {
      share:
        clicks.kind === "none"
          ? null
          : share(total(current.clicks), total(current.visits)),
      previous:
        clicks.kind === "none"
          ? null
          : share(total(previous.clicks), total(previous.visits)),
      label: fallback
        ? "key events per visit"
        : "of visits clicked a call to action",
    },
    states: [input.sources.posthog],
    empty: sourceGap(input.sources.posthog),
  });
}

function clicked(input: FlowInput): FlowStep {
  const { current, previous, clicks } = input;
  const fallback = clicks.kind === "key_events";
  const noSignups = signupGap(input) !== null;
  return step({
    id: "clicked",
    label: "Clicked",
    unit: fallback ? "key events, standing in for clicks" : "CTA clicks",
    value: total(current.clicks),
    previous: total(previous.clicks),
    metrics: channelMetrics(current.clicks, previous.clicks),
    byChannel: byChannel(input, (p) => p.clicks),
    toNext: {
      share: noSignups
        ? null
        : share(total(current.signups), total(current.clicks)),
      previous: noSignups
        ? null
        : share(total(previous.signups), total(previous.clicks)),
      label: fallback ? "signups per key event" : "of clicks led to a signup",
    },
    states: [input.sources.posthog],
    empty: clicks.kind === "none" ? clicks.empty : null,
    fallback,
    notes: fallback
      ? [
          `No click IDs yet, so key events stand in for clicks: PostHog key events (${clicks.events.join(", ")}), counted per event and read live from PostHog. See Attribution in Settings → Integrations.`,
        ]
      : ["The first site event carrying each click_id."],
  });
}

function signedUp(input: FlowInput): FlowStep {
  const { current, previous } = input;
  const pay = billing(input);
  const unknownShare = (p: FlowPeriod) =>
    share(p.signups.unknown, total(p.signups));
  return step({
    id: "signed_up",
    label: "Signed up",
    unit: "accounts",
    value: total(current.signups),
    previous: total(previous.signups),
    metrics: [
      ...channelMetrics(current.signups, previous.signups),
      {
        ...metric("unknown_share", "Unknown source", unknownShare, input),
        format: "share",
      },
    ],
    byChannel: byChannel(input, (p) => p.signups),
    toNext:
      input.scope === "page"
        ? null
        : {
            share: pay.empty
              ? null
              : share(started(current), total(current.signups)),
            previous: pay.empty
              ? null
              : share(started(previous), total(previous.signups)),
            label:
              "trials and subscriptions per signup (not matched per account)",
          },
    states: [input.sources.posthog],
    empty: signupGap(input),
    notes: [
      "The first account per click_id; its channel is its click's when the click came at most 7 days before. Unknown: no click_id, or no click in time.",
    ],
  });
}

const numbers = (p: FlowPeriod, id: string) =>
  p.stores.find((entry) => entry.id === id) ?? null;

const amount = (p: FlowPeriod, currency: string) =>
  p.revenue.revenue.find((entry) => entry.currency === currency)?.amount ?? 0;

/** Why a store that is on has no numbers in the range. */
function storeGap(state: FlowSourceState, hasData: boolean): FlowEmpty | null {
  const gap = sourceGap(state);
  if (gap || hasData) return gap;
  return {
    reason:
      state.dataThrough === null
        ? `${state.label}: ${state.lastRun?.message ?? "no reports yet."}`
        : `${state.label} has no reports in this range.`,
    fix:
      state.dataThrough === null
        ? "Waiting for first store reports"
        : "Waiting for store reports",
    href: null,
  };
}

function store(input: FlowInput): FlowStep {
  const { sources, current, previous } = input;
  const states = [sources.app_store, sources.google_play];
  const on = states.filter((state) => state.enabled);
  const gaps = on.map((state) =>
    storeGap(state, numbers(current, state.id) !== null),
  );
  const open = gaps.filter((gap) => gap !== null);
  // A store that needs the owner comes before one that is only waiting.
  const first = open.find((gap) => gap.href !== null) ?? open[0];
  // Each store in a few words; the full messages are in the notes.
  const brief = on.flatMap((state, index) => {
    const gap = gaps[index];
    if (!gap) return [];
    if (state.lastRun?.status === "error" && !state.lastSuccessAt) {
      return [`${state.label}: last run failed.`];
    }
    return gap.href === null && state.dataThrough === null
      ? [`${state.label}: no reports yet.`]
      : [gap.reason];
  });
  const empty =
    on.length === 0
      ? NO_STORE
      : open.length === on.length && first
        ? { ...first, reason: brief.join(" ") }
        : null;
  const views = (p: FlowPeriod) => sum(p.stores.map((s) => s.pageViews ?? 0));
  const downloads = (p: FlowPeriod) =>
    sum(p.stores.map((s) => s.downloads ?? 0));
  const metrics: FlowMetric[] = on.flatMap((state) => [
    metric(
      `${state.id}_page_views`,
      `${state.label} product page views`,
      (p) => numbers(p, state.id)?.pageViews ?? null,
      input,
    ),
    metric(
      `${state.id}_downloads`,
      `${state.label} downloads`,
      (p) => numbers(p, state.id)?.downloads ?? null,
      input,
    ),
  ]);
  return step({
    id: "store",
    label: "Store",
    unit: "downloads",
    value: downloads(current),
    previous: downloads(previous),
    metrics,
    byChannel: null,
    toNext: {
      share: share(downloads(current), views(current)),
      previous: share(downloads(previous), views(previous)),
      label: "of product page views became a download",
    },
    states,
    empty,
    notes: [
      ...(input.scope === "page"
        ? ["Store campaigns that name this page."]
        : []),
      ...open.map((gap) => gap.reason),
    ],
  });
}

function paying(input: FlowInput): FlowStep {
  const { sources, current, previous } = input;
  const currencies = sort(
    [
      ...new Set(
        [...current.revenue.revenue, ...previous.revenue.revenue].map(
          (entry) => entry.currency,
        ),
      ),
    ],
    (a, b) => a.localeCompare(b),
  );
  const testData = input.scope === "site" && input.sandboxed.length > 0;
  return step({
    id: "paying",
    label: "Paying",
    unit: "new subscriptions",
    value: current.revenue.newSubscriptions,
    previous: previous.revenue.newSubscriptions,
    metrics: [
      metric("new_trials", "New trials", (p) => p.revenue.newTrials, input),
      metric(
        "new_subscriptions",
        "New subscriptions",
        (p) => p.revenue.newSubscriptions,
        input,
      ),
      metric(
        "active_subscriptions",
        "Active subscriptions",
        (p) => p.revenue.activeSubscriptions,
        input,
      ),
      ...currencies.map((currency) => ({
        ...metric(
          `revenue_${currency}`,
          `Revenue (${currency})`,
          (p) => amount(p, currency),
          input,
        ),
        format: "money" as const,
        currency,
      })),
    ],
    byChannel: null,
    toNext: null,
    states: [sources.paddle, sources.revenuecat],
    empty: billing(input).empty,
    notes: testData
      ? [
          `${input.sandboxed.join(" and ")} ${input.sandboxed.length === 1 ? "reads its" : "read their"} sandbox: test data.`,
        ]
      : [],
    testData,
  });
}

export { visited, clicked, signedUp, store, paying };
