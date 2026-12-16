import { describe, expect, it } from "vitest";
import { indexHistory } from "./indexHistory";

function answer(path: string, at: string, verdict: string, coverage: string) {
  return {
    path,
    inspectedAt: `${at}T10:00:00.000Z`,
    verdict,
    coverageState: coverage,
    indexingState: null,
    pageFetchState: null,
  };
}

describe("indexHistory", () => {
  it("replays each page's newest answer as of every day", () => {
    const { days, reasons } = indexHistory(
      [
        answer("/a", "2026-12-01", "PASS", "Submitted and indexed"),
        answer(
          "/b",
          "2026-12-01",
          "NEUTRAL",
          "Crawled - currently not indexed",
        ),
        answer("/b", "2026-12-03", "PASS", "Submitted and indexed"),
        // Not meant to rank: never counted as a problem.
        answer("/c", "2026-12-02", "NEUTRAL", "Excluded by 'noindex' tag"),
      ],
      new Map(),
      new Date("2026-12-03T12:00:00Z"),
    );
    expect(days).toEqual([
      { date: "2026-12-01", indexed: 1, notIndexed: 1 },
      { date: "2026-12-02", indexed: 1, notIndexed: 1 },
      { date: "2026-12-03", indexed: 2, notIndexed: 0 },
    ]);
    expect(reasons.get("crawled_not_indexed")).toEqual([1, 1, 0]);
  });
});
