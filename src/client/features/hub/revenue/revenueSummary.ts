import { reverse, sort } from "remeda";
import type { HubRevenueRow } from "./revenueQueries";

// Seenly growth hub, area E (fork feature, see FORK-CHANGES.md): the
// screen's sums. Counts add up across currencies and providers; money is
// shown in one currency at a time, because amounts in different
// currencies don't add up.

export type RevenueTotals = {
  newSubscriptions: number;
  newTrials: number;
  /** Null when no provider reports it. */
  trialConversions: number | null;
  revenue: number;
  refunds: number;
  refundCount: number;
  /** Null when no provider reports it. */
  activeSubscriptions: number | null;
};

export type RevenueDayTotals = RevenueTotals & { date: string };

export type ProviderTotals = RevenueTotals & { provider: string };

function groupBy<K>(rows: HubRevenueRow[], key: (row: HubRevenueRow) => K) {
  const groups = new Map<K, HubRevenueRow[]>();
  for (const row of rows) {
    const list = groups.get(key(row));
    if (list) list.push(row);
    else groups.set(key(row), [row]);
  }
  return groups;
}

const nullableSum = (values: (number | null)[]) =>
  values.some((value) => value !== null)
    ? values.reduce<number>((total, value) => total + (value ?? 0), 0)
    : null;

const sum = (list: HubRevenueRow[], pick: (row: HubRevenueRow) => number) =>
  list.reduce((total, row) => total + pick(row), 0);

function totalsOf(rows: HubRevenueRow[], currency: string): RevenueTotals {
  const money = rows.filter((row) => row.currency === currency);
  return {
    newSubscriptions: sum(rows, (row) => row.newSubscriptions),
    newTrials: sum(rows, (row) => row.newTrials),
    trialConversions: nullableSum(rows.map((row) => row.trialConversions)),
    revenue: sum(money, (row) => row.revenue),
    refunds: sum(money, (row) => row.refunds),
    refundCount: sum(rows, (row) => row.refundCount),
    activeSubscriptions: nullableSum(
      rows.map((row) => row.activeSubscriptions),
    ),
  };
}

/** Currencies with money in them, the biggest first. */
export function currenciesOf(rows: HubRevenueRow[]): string[] {
  const revenue = new Map<string, number>();
  for (const row of rows) {
    revenue.set(row.currency, (revenue.get(row.currency) ?? 0) + row.revenue);
  }
  return sort(
    [...revenue.entries()],
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
  ).map(([currency]) => currency);
}

/** Every day from `from` to `to`, quiet days as zero. */
export function dayTotals(
  rows: HubRevenueRow[],
  from: string,
  to: string,
  currency: string,
): RevenueDayTotals[] {
  const byDate = groupBy(rows, (row) => row.date);
  const newest = rows.reduce(
    (latest, row) => (row.date > latest ? row.date : latest),
    "",
  );
  const days: RevenueDayTotals[] = [];
  for (
    let t = Date.parse(`${from}T00:00:00Z`);
    t <= Date.parse(`${to}T00:00:00Z`);
    t += 86_400_000
  ) {
    const date = new Date(t).toISOString().slice(0, 10);
    const list = byDate.get(date);
    // A day without rows had nothing: no paying subscription either. A
    // day after the newest read is not known yet.
    days.push(
      list
        ? { ...totalsOf(list, currency), date }
        : {
            ...totalsOf([], currency),
            activeSubscriptions: date > newest ? null : 0,
            date,
          },
    );
  }
  return days;
}

/** The period's sums; active subscriptions as of its last day read. */
export function periodTotals(days: RevenueDayTotals[]): RevenueTotals {
  const add = (pick: (day: RevenueDayTotals) => number) =>
    days.reduce((total, day) => total + pick(day), 0);
  return {
    newSubscriptions: add((day) => day.newSubscriptions),
    newTrials: add((day) => day.newTrials),
    trialConversions: nullableSum(days.map((day) => day.trialConversions)),
    revenue: add((day) => day.revenue),
    refunds: add((day) => day.refunds),
    refundCount: add((day) => day.refundCount),
    activeSubscriptions:
      reverse(days).find((day) => day.activeSubscriptions !== null)
        ?.activeSubscriptions ?? null,
  };
}

/** One line per provider over the whole period. */
export function providerTotals(
  rows: HubRevenueRow[],
  to: string,
  currency: string,
): ProviderTotals[] {
  return [...groupBy(rows, (row) => row.provider).entries()].map(
    ([provider, list]) => ({
      ...totalsOf(list, currency),
      provider,
      activeSubscriptions: nullableSum(
        list
          .filter((row) => row.date === to)
          .map((row) => row.activeSubscriptions),
      ),
    }),
  );
}

const moneyFormat = (currency: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency });

/** Minor units to major ones (1250 USD cents → 12.5). */
export function toMajor(minor: number, currency: string): number {
  const digits = moneyFormat(currency).resolvedOptions().maximumFractionDigits;
  return minor / 10 ** (digits ?? 2);
}

/** "$12.50" for an amount in major units. */
export function formatMajor(major: number, currency: string): string {
  return moneyFormat(currency).format(major);
}

/** "$12.50" from minor units. */
export function formatMoney(minor: number, currency: string): string {
  return formatMajor(toMajor(minor, currency), currency);
}

/** For tiles and axes: "$12.50" under 1,000 ("$800" when whole), "$12.3K"
 *  from there. */
export function formatMajorShort(major: number, currency: string): string {
  if (Math.abs(major) < 1000) {
    return Number.isInteger(major)
      ? new Intl.NumberFormat("en-US", {
          style: "currency",
          currency,
          maximumFractionDigits: 0,
        }).format(major)
      : formatMajor(major, currency);
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(major);
}
