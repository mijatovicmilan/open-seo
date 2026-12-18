import { expect, it } from "vitest";
import { compareWindows, rate } from "./measurements";
it("keeps immature cohorts distinct from zero returns", () => {
  expect(rate(0, 0)).toBeNull();
  expect(rate(0, 5)).toBe(0);
});
it("compares equal complete windows on either side of a release, skipping launch day and partial dates", () => {
  const days = Array.from({ length: 16 }, (_, i) => ({
    date: "2026-01-" + String(i + 1).padStart(2, "0"),
    value: i === 7 ? 99 : i < 7 ? 1 : 2,
    partial: i === 15,
  }));
  expect(compareWindows(days, "2026-01-08", 7)).toEqual({
    before: 7,
    after: 14,
  });
  expect(compareWindows(days, "2026-01-09", 7)).toBeNull();
  expect(compareWindows(days.slice(1), "2026-01-08", 7)).toBeNull();
});
