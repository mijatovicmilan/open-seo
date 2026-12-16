import { z } from "zod";
import type { CRUX_METRICS } from "@/shared/hubEnums";

// Seenly growth hub, area F (Quality, fork feature, see FORK-CHANGES.md):
// the Quality screen's request, and the Core Web Vitals thresholds the
// connector (for its change annotations) and the screen share.

export const hubQualitySchema = z.object({ projectId: z.string().min(1) });

/** The Quality screen's span for errors: its tiles, chart and issue list. */
export const QUALITY_DAYS = 14;

/** New Sentry issues over 7, 28 or 90 days against the span before. */
export const newErrorsSchema = z.object({
  projectId: z.string().min(1),
  days: z.union([z.literal(7), z.literal(28), z.literal(90)]),
});

export type CruxMetric = (typeof CRUX_METRICS)[number];
export type CwvRating = "good" | "ni" | "poor";

/** Google's p75 thresholds: at or under the first is good, over the
 *  second is poor. Milliseconds, except CLS. */
export const CWV_THRESHOLDS: Record<CruxMetric, readonly [number, number]> = {
  lcp: [2500, 4000],
  inp: [200, 500],
  cls: [0.1, 0.25],
  fcp: [1800, 3000],
  ttfb: [800, 1800],
};

export const CWV_LABEL: Record<CruxMetric, string> = {
  lcp: "LCP",
  inp: "INP",
  cls: "CLS",
  fcp: "FCP",
  ttfb: "TTFB",
};

export const CWV_RATING_LABEL: Record<CwvRating, string> = {
  good: "Good",
  ni: "Needs improvement",
  poor: "Poor",
};

export function cwvRating(metric: CruxMetric, p75: number): CwvRating {
  const [good, poor] = CWV_THRESHOLDS[metric];
  if (p75 <= good) return "good";
  return p75 <= poor ? "ni" : "poor";
}

/** "2.4 s", "180 ms", "0.08". */
export function formatCwv(metric: CruxMetric, p75: number): string {
  if (metric === "cls") return p75.toFixed(2);
  return p75 >= 1000 ? `${(p75 / 1000).toFixed(1)} s` : `${Math.round(p75)} ms`;
}
