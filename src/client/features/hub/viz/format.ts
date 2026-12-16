// Seenly growth hub, charts (fork feature, see FORK-CHANGES.md): how hub
// numbers are written. Whole numbers under 10,000, compact above (12.3K);
// percents with one decimal under 10%, whole above. Optic's fmtInt and
// fmtCompact do the counting.
import { fmtCompact, fmtInt } from "@/client/components/optic";

/** 9,812 · 12.3K · 4.1M; "–" for null. */
export function fmtCount(value: number | null | undefined): string {
  if (value == null) return "–";
  return Math.abs(value) < 10_000
    ? fmtInt(Math.round(value))
    : fmtCompact(value);
}

/** A share or rate given as 0..1: "4.2%", "38%", "<0.1%". */
export function fmtPercent(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "–";
  const pct = value * 100;
  if (pct > 0 && pct < 0.1) return "<0.1%";
  return `${Math.abs(pct) < 10 ? pct.toFixed(1) : Math.round(pct)}%`;
}

/** `part` of `whole` as a percent; "–" when there is no whole. */
export function fmtShare(part: number, whole: number): string {
  return whole > 0 ? fmtPercent(part / whole) : "–";
}

/** "Dec 14" from YYYY-MM-DD, read as a calendar day. */
export function fmtDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}
