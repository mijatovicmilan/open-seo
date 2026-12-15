import { describe, expect, it } from "vitest";
import { addDays } from "../traffic/zonedDays";
import { describeChange, readChange } from "./changeRead";

const DATE = "2026-11-01";
const LAST = "2026-12-10";

/** `before` a day for the 28 days before DATE, `after` a day from it. */
function series(before: number, after: number) {
  const out = new Map<string, number>();
  for (let back = 1; back <= 28; back += 1)
    out.set(addDays(DATE, -back), before);
  for (let day = 0; day < 28; day += 1) out.set(addDays(DATE, day), after);
  return out;
}

const steady = (count: number, wobble = 0) =>
  Array.from({ length: count }, (_, i) =>
    series(10, 10 + (i % 2 === 0 ? wobble : -wobble)),
  );

const read = (
  page: Map<string, number>,
  controls: Map<string, number>[],
  lastDay = LAST,
) => readChange({ date: DATE, lastDay, page, controls, metric: "clicks" });

describe("change read", () => {
  it("credits a jump that comparable pages did not make", () => {
    const result = read(series(5, 10), steady(8));
    const [short, long] = result.windows;
    expect(long?.page).toMatchObject({ before: 5, after: 10, change: 1 });
    expect(long?.controls.change).toBe(0);
    expect(long?.effect).toBeCloseTo(1);
    expect(short?.effect).toBeCloseTo(1);
    expect(long?.placebo).toBe(0);
    expect(result.confidence).toBe("high");
  });

  it("nets out a move every comparable page made too", () => {
    const controls = Array.from({ length: 8 }, () => series(10, 20));
    const result = read(series(5, 10), controls);
    expect(result.windows.at(-1)?.effect).toBeCloseTo(0);
    expect(result.confidence).toBe("low");
  });

  it("is not sure when comparable pages swing as much on their own", () => {
    const result = read(series(5, 10), steady(8, 9));
    expect(result.windows.at(-1)?.placebo).toBeGreaterThan(0.25);
    expect(result.confidence).toBe("low");
  });

  it("caps a read whose window after is still running", () => {
    const result = read(series(5, 10), steady(8), addDays(DATE, 9));
    expect(result.windows.map((window) => window.daysAfter)).toEqual([10, 10]);
    expect(result.confidence).toBe("medium");
  });

  it.each([
    ["too few days after", series(5, 10), addDays(DATE, 5)],
    ["nothing before", series(0, 10), LAST],
  ])("reads nothing with %s", (_name, page, lastDay) => {
    expect(read(page, steady(8), lastDay).confidence).toBe("none");
  });

  it("reads nothing when every comparable page drops to zero", () => {
    const controls = Array.from({ length: 8 }, () => series(10, 0));
    const result = read(series(5, 0), controls);
    expect(result.windows.at(-1)?.effect).toBeNull();
    expect(result.confidence).toBe("none");
  });

  // The MCP tool once said "+664%" and "Confidence: none." for this.
  it("words a small page's read as the drawer does", () => {
    const text = describeChange(read(series(0.5, 2), []), "clicks");
    expect(text).toContain("14 in the 28 days before, 56 in the 28 days after");
    expect(text).not.toMatch(/[+−]\d+%|Confidence:/);
  });
});
