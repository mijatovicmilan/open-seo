import { utcDay } from "../hubDb";

// Seenly growth hub, Traffic (fork feature, see FORK-CHANGES.md): traffic
// days are days in the PostHog project's time zone; clicks and signups are
// instants. These convert between the two.

const DAY_MS = 86_400_000;

function zoneOrUtc(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone }).resolvedOptions()
      .timeZone;
  } catch {
    return "UTC";
  }
}

/** "2026-12-15": the day `now` falls on in `timeZone` (UTC if unknown). */
export function zonedDay(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: zoneOrUtc(timeZone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** The day `days` after `day` (negative for before). */
export function addDays(day: string, days: number): string {
  return utcDay(new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS));
}

/** How far `timeZone` is ahead of UTC at instant `at`, in ms. */
function offsetAt(at: number, timeZone: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(new Date(at))
      .map((part) => [part.type, Number(part.value)]),
  );
  const local = Date.UTC(
    parts.year ?? 1970,
    (parts.month ?? 1) - 1,
    parts.day ?? 1,
    parts.hour ?? 0,
    parts.minute ?? 0,
    parts.second ?? 0,
  );
  return local - Math.floor(at / 1000) * 1000;
}

/** The ISO instant `day` starts at in `timeZone`. */
export function zonedDayStart(day: string, timeZone: string): string {
  const zone = zoneOrUtc(timeZone);
  const midnight = Date.parse(`${day}T00:00:00Z`);
  const guess = midnight - offsetAt(midnight, zone);
  // Once more, in case the offset changes between the guess and midnight.
  return new Date(midnight - offsetAt(guess, zone)).toISOString();
}
