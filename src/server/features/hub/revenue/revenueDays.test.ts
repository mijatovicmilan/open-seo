import { describe, expect, it } from "vitest";
import { dailyRevenueRows } from "./revenueDays";

const sub = (
  over: Partial<
    Parameters<typeof dailyRevenueRows>[0]["subscriptions"][number]
  >,
) => ({
  customerId: "ctm_1",
  currency: "USD",
  startedAt: "2026-12-01T10:00:00Z",
  trial: false,
  firstPaidAt: "2026-12-01T10:00:00Z",
  endedAt: null,
  ...over,
});

describe("dailyRevenueRows", () => {
  it("counts a trial on its start day and its conversion on the first paid day", () => {
    const rows = dailyRevenueRows(
      {
        subscriptions: [
          sub({
            trial: true,
            startedAt: "2026-12-01T23:30:00Z",
            firstPaidAt: "2026-12-08T23:30:00Z",
          }),
        ],
        payments: [],
        refunds: [],
      },
      "2026-12-01",
      "2026-12-09",
    );
    const byDate = Object.fromEntries(rows.map((row) => [row.date, row]));
    expect(byDate["2026-12-01"]).toMatchObject({
      newTrials: 1,
      newSubscriptions: 0,
      activeSubscriptions: 0,
    });
    expect(byDate["2026-12-08"]).toMatchObject({
      newSubscriptions: 1,
      trialConversions: 1,
      activeSubscriptions: 1,
    });
    expect(byDate["2026-12-09"]?.activeSubscriptions).toBe(1);
  });

  it("stops counting a subscription as active on the day it ends", () => {
    const rows = dailyRevenueRows(
      {
        subscriptions: [sub({ endedAt: "2026-12-03T08:00:00Z" })],
        payments: [],
        refunds: [],
      },
      "2026-12-01",
      "2026-12-04",
    );
    expect(rows.map((row) => [row.date, row.activeSubscriptions])).toEqual([
      ["2026-12-01", 1],
      ["2026-12-02", 1],
    ]);
  });

  it("keeps money per currency and leaves out what falls outside the range", () => {
    const rows = dailyRevenueRows(
      {
        subscriptions: [],
        payments: [
          { at: "2026-12-02T01:00:00Z", currency: "USD", amount: 399 },
          { at: "2026-12-02T05:00:00Z", currency: "EUR", amount: 500 },
          { at: "2026-11-30T05:00:00Z", currency: "USD", amount: 999 },
        ],
        refunds: [{ at: "2026-12-02T09:00:00Z", currency: "USD", amount: 399 }],
      },
      "2026-12-01",
      "2026-12-02",
    );
    expect(
      rows.map((row) => [
        row.currency,
        row.revenue,
        row.refunds,
        row.refundCount,
      ]),
    ).toEqual([
      ["EUR", 500, 0, 0],
      ["USD", 399, 399, 1],
    ]);
  });
});
