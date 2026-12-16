import { afterEach, describe, expect, it, vi } from "vitest";
import { readRevenuecatDays } from "./revenuecatApi";

// RevenueCat's charts as its API v2 reference documents them (no real
// project to check against): realtime charts as flat points with measure
// and segment indexes, cohorts in Unix seconds.

const DEC_1 = Date.parse("2026-12-01T00:00:00Z") / 1000;
const DEC_2 = DEC_1 + 86_400;

const CHARTS: Record<string, unknown> = {
  revenue: {
    yaxis_currency: "EUR",
    measures: [{ display_name: "Transactions" }, { display_name: "Revenue" }],
    segments: [{ is_total: false }, { is_total: true }],
    values: [
      { cohort: DEC_1, measure: 1, segment: 1, value: 12.5 },
      { cohort: DEC_1, measure: 1, segment: 0, value: 99 },
      { cohort: DEC_1, measure: 0, segment: 1, value: 3 },
      { cohort: DEC_2, measure: 1, segment: 1, value: 4.99 },
    ],
  },
  actives_new: { values: [{ cohort: DEC_1, measure: 0, value: 2 }] },
  trials_new: { values: [[DEC_2, 3]] },
  refunds: {
    measures: [
      { display_name: "Refunds", unit: "#" },
      { display_name: "Refunded", unit: "€" },
    ],
    values: [
      { cohort: DEC_2, measure: 0, value: 1 },
      { cohort: DEC_2, measure: 1, value: 4.99 },
    ],
  },
  actives: {
    values: [
      { cohort: DEC_1, measure: 0, value: 10 },
      { cohort: DEC_2, measure: 0, value: 11 },
    ],
  },
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("readRevenuecatDays", () => {
  it("turns the daily charts into rows in the chart currency's minor units", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const name = new URL(url).pathname.split("/").at(-1) ?? "";
        return new Response(JSON.stringify(CHARTS[name]), { status: 200 });
      }),
    );

    const rows = await readRevenuecatDays(
      "sk_test",
      "proj1",
      "2026-12-01",
      "2026-12-02",
    );

    expect(rows).toEqual([
      {
        date: "2026-12-01",
        currency: "EUR",
        newSubscriptions: 2,
        newTrials: 0,
        trialConversions: null,
        revenue: 1250,
        refunds: 0,
        refundCount: 0,
        activeSubscriptions: 10,
      },
      {
        date: "2026-12-02",
        currency: "EUR",
        newSubscriptions: 0,
        newTrials: 3,
        trialConversions: null,
        revenue: 499,
        refunds: 499,
        refundCount: 1,
        activeSubscriptions: 11,
      },
    ]);
  });
});
