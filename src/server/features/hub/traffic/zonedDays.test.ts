import { describe, expect, it } from "vitest";
import { zonedDay, zonedDayStart } from "./zonedDays";

describe("zoned days", () => {
  it("finds the day and its first instant in the PostHog project's zone", () => {
    expect(zonedDay(new Date("2026-12-14T23:30:00Z"), "Europe/Belgrade")).toBe(
      "2026-12-15",
    );
    expect(zonedDayStart("2026-12-15", "Europe/Belgrade")).toBe(
      "2026-12-14T23:00:00.000Z",
    );
    // The day summer time ends in New York (UTC-4 at midnight).
    expect(zonedDayStart("2026-11-01", "America/New_York")).toBe(
      "2026-11-01T04:00:00.000Z",
    );
    expect(zonedDayStart("2026-12-15", "Not/AZone")).toBe(
      "2026-12-15T00:00:00.000Z",
    );
  });
});
