import { sort } from "remeda";

// Seenly growth hub, area E (fork feature, see FORK-CHANGES.md): the one
// shape every billing provider ends in, a day's numbers per currency, and
// the rules that turn a provider's raw records into it. A provider that
// lists records (Paddle, Stripe) maps them to RevenueFacts and calls
// dailyRevenueRows; one that reports daily totals (RevenueCat) builds
// RevenueDay rows itself.

/** One UTC day in one currency. Amounts in the currency's minor units. */
export type RevenueDay = {
  date: string;
  currency: string;
  newSubscriptions: number;
  newTrials: number;
  trialConversions: number | null;
  revenue: number;
  refunds: number;
  refundCount: number;
  activeSubscriptions: number | null;
};

/** A subscription as every provider can describe it. ISO timestamps. */
type RevenueSubscription = {
  /** The provider's customer id. Attribution to a signup channel joins
   *  here once the app stores it beside its account id (Discovery). */
  customerId: string;
  currency: string;
  /** When it started: the trial's start when it had one. */
  startedAt: string;
  trial: boolean;
  /** The first paid charge; null while it is still a trial. */
  firstPaidAt: string | null;
  /** Canceled or paused: no longer a paying subscription from then on. */
  endedAt: string | null;
};

/** A payment or a refund: an amount in minor units at a moment. */
type RevenueMoney = { at: string; currency: string; amount: number };

export type RevenueFacts = {
  subscriptions: RevenueSubscription[];
  payments: RevenueMoney[];
  refunds: RevenueMoney[];
};

/** The UTC days from `from` to `to`, both included. */
function daysBetween(from: string, to: string): string[] {
  const days: string[] = [];
  for (
    let t = Date.parse(`${from}T00:00:00Z`);
    t <= Date.parse(`${to}T00:00:00Z`);
    t += 86_400_000
  ) {
    days.push(new Date(t).toISOString().slice(0, 10));
  }
  return days;
}

const day = (iso: string) => new Date(iso).toISOString().slice(0, 10);

/** Daily rows for `from`..`to` (UTC days, inclusive). A day and currency
 *  gets a row only when something happened or a subscription was active,
 *  so a quiet day reads as zero. */
export function dailyRevenueRows(
  facts: RevenueFacts,
  from: string,
  to: string,
): RevenueDay[] {
  const rows = new Map<string, RevenueDay>();
  const inRange = (date: string) => date >= from && date <= to;
  const row = (date: string, currency: string) => {
    const key = `${date}|${currency}`;
    let found = rows.get(key);
    if (!found) {
      found = {
        date,
        currency,
        newSubscriptions: 0,
        newTrials: 0,
        trialConversions: 0,
        revenue: 0,
        refunds: 0,
        refundCount: 0,
        activeSubscriptions: 0,
      };
      rows.set(key, found);
    }
    return found;
  };

  for (const sub of facts.subscriptions) {
    const started = day(sub.startedAt);
    if (sub.trial && inRange(started)) row(started, sub.currency).newTrials++;
    if (!sub.firstPaidAt) continue;
    const paid = day(sub.firstPaidAt);
    if (inRange(paid)) {
      const target = row(paid, sub.currency);
      target.newSubscriptions++;
      if (sub.trial)
        target.trialConversions = (target.trialConversions ?? 0) + 1;
    }
  }
  for (const payment of facts.payments) {
    const date = day(payment.at);
    if (inRange(date)) row(date, payment.currency).revenue += payment.amount;
  }
  for (const refund of facts.refunds) {
    const date = day(refund.at);
    if (!inRange(date)) continue;
    const target = row(date, refund.currency);
    target.refunds += refund.amount;
    target.refundCount++;
  }

  // Paying at the end of a day: first paid on or before it, not ended by
  // then (an end during the day ends it that day).
  const paying = facts.subscriptions.flatMap((sub) =>
    sub.firstPaidAt
      ? [
          {
            currency: sub.currency,
            from: day(sub.firstPaidAt),
            until: sub.endedAt ? day(sub.endedAt) : null,
          },
        ]
      : [],
  );
  for (const date of daysBetween(from, to)) {
    for (const sub of paying) {
      if (sub.from > date || (sub.until !== null && sub.until <= date))
        continue;
      const target = row(date, sub.currency);
      target.activeSubscriptions = (target.activeSubscriptions ?? 0) + 1;
    }
  }

  return sort(
    [...rows.values()],
    (a, b) =>
      a.date.localeCompare(b.date) || a.currency.localeCompare(b.currency),
  );
}

/** Minor units for an amount in major units ("12.5" USD → 1250). */
export function toMinorUnits(amount: number, currency: string): number {
  let digits = 2;
  try {
    digits =
      new Intl.NumberFormat("en", {
        style: "currency",
        currency,
      }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    // An unknown code: assume cents.
  }
  return Math.round(amount * 10 ** digits);
}
