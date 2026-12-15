import { describe, expect, it } from "vitest";
import { errorSpikes } from "./sentrySignals";

const days = (events: number[]) =>
  events.map((count, index) => ({
    date: `2026-12-${String(index + 1).padStart(2, "0")}`,
    events: count,
  }));

describe("errorSpikes", () => {
  it("flags a day at three times the week's median, from 20 events", () => {
    expect(errorSpikes(days([5, 6, 4, 5, 7, 5, 6, 19, 30, 6]))).toEqual([
      { date: "2026-12-09", events: 30, usual: 6 },
    ]);
  });

  it("judges nothing before a full week of history", () => {
    expect(errorSpikes(days([0, 0, 0, 50]))).toEqual([]);
  });
});
