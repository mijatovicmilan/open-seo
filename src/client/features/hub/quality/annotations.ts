import type { ChartNote } from "@/client/features/charts/TimeSeriesChart";
import type { QualityAnnotation } from "./qualityQueries";

// Seenly growth hub, area F (Quality): how hub annotations look on the
// Quality screen's charts and timeline.

const KIND_LABEL: Record<string, string> = {
  release: "Release",
  error_new: "New error",
  error_regression: "Error back",
  error_spike: "Error spike",
  cwv_change: "Web Vitals",
};

export const SEVERITY_COLOR: Record<string, string> = {
  good: "var(--o-good)",
  warn: "var(--o-warn)",
  bad: "var(--o-bad)",
  info: "var(--o-info)",
};

export function kindLabel(note: QualityAnnotation): string {
  return KIND_LABEL[note.kind] ?? note.source;
}

export function toChartNote(note: QualityAnnotation): ChartNote {
  return {
    kind: note.kind,
    label: kindLabel(note),
    color: SEVERITY_COLOR[note.severity] ?? "var(--o-ink-3)",
    text: note.title,
    date: note.date,
    url: note.url,
    id: note.id,
  };
}

/** Site-wide annotations on the point (sorted keys, YYYY-MM-DD) whose
 *  bucket holds their day: the first key on or after it, within `span`
 *  days before that key. */
export function notesByPoint(
  keys: readonly string[],
  annotations: readonly QualityAnnotation[],
  span: number,
  include: (note: QualityAnnotation) => boolean = () => true,
): Map<string, ChartNote[]> {
  const out = new Map<string, ChartNote[]>();
  for (const note of annotations) {
    if (note.path !== null || !include(note)) continue;
    const key = keys.find((candidate) => candidate >= note.date);
    if (!key) continue;
    const start = new Date(`${key}T00:00:00Z`);
    start.setUTCDate(start.getUTCDate() - span + 1);
    if (note.date < start.toISOString().slice(0, 10)) continue;
    out.set(key, [...(out.get(key) ?? []), toChartNote(note)]);
  }
  return out;
}
