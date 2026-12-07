import type { Insights } from "@/client/features/gsc-history/types";

type Annotation = Insights["annotations"][number];

export const ANNOTATION_STYLES: Record<
  Annotation["kind"],
  { color: string; label: string }
> = {
  // Optic tokens, so notes follow the light and dark palettes.
  deploy: { color: "var(--o-warn)", label: "Deploy" },
  page: { color: "var(--o-good)", label: "Page" },
  link: { color: "var(--chart-5)", label: "Link" },
  note: { color: "var(--o-ink-3)", label: "Note" },
  outreach: { color: "var(--chart-5)", label: "Outreach link" },
  first_seen: { color: "var(--o-info)", label: "New page" },
};

export function formatDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}
