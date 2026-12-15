import { describe, expect, it } from "vitest";
import { cwvChanges, parseCruxHistory } from "./cruxApi";

const period = (month: number, day: number) => ({
  firstDate: { year: 2026, month, day: 1 },
  lastDate: { year: 2026, month, day },
});

describe("parseCruxHistory", () => {
  it("reads string and NaN values and skips periods without data", () => {
    const rows = parseCruxHistory({
      record: {
        collectionPeriods: [period(11, 28), period(12, 5)],
        metrics: {
          cumulative_layout_shift: {
            histogramTimeseries: [
              { densities: [0.9, "NaN"] },
              { densities: [0.06, "NaN"] },
              { densities: [0.04, "NaN"] },
            ],
            percentilesTimeseries: { p75s: ["0.05", null] },
          },
          experimental_time_to_first_byte: {
            histogramTimeseries: [{ densities: [0.7, 0.8] }],
            percentilesTimeseries: { p75s: [900, 700] },
          },
          navigation_types: { fractionTimeseries: {} },
        },
      },
    });
    expect(rows).toEqual([
      {
        periodEnd: "2026-11-28",
        metric: "cls",
        p75: 0.05,
        good: 0.9,
        poor: 0.04,
      },
      {
        periodEnd: "2026-11-28",
        metric: "ttfb",
        p75: 900,
        good: 0.7,
        poor: 0.7,
      },
      {
        periodEnd: "2026-12-05",
        metric: "ttfb",
        p75: 700,
        good: 0.8,
        poor: 0.8,
      },
    ]);
  });
});

const lcp = (periodEnd: string, p75: number | null) => ({
  periodEnd,
  metric: "lcp" as const,
  p75,
  good: null,
  poor: null,
});

describe("cwvChanges", () => {
  it("marks only crossings into another rating, across gaps", () => {
    const changes = cwvChanges([
      lcp("2026-11-21", 2400),
      lcp("2026-11-07", 2300),
      lcp("2026-11-28", null),
      lcp("2026-12-05", 4200),
      lcp("2026-12-12", 2100),
    ]);
    expect(
      changes.map(({ periodEnd, severity }) => [periodEnd, severity]),
    ).toEqual([
      ["2026-12-05", "bad"],
      ["2026-12-12", "good"],
    ]);
    expect(changes[0]?.title).toBe("LCP slipped to poor");
  });
});
