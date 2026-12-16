import { Popover } from "@base-ui/react/popover";
import {
  FileMagnifyingGlassIcon,
  LightbulbIcon,
  PlugIcon,
  TreeStructureIcon,
  WindowsLogoIcon,
  type Icon,
} from "@phosphor-icons/react";
import {
  siAppstore,
  siCloudflare,
  siGooglechrome,
  siGoogleplay,
  siGooglesearchconsole,
  siPaddle,
  siPosthog,
  siRevenuecat,
  siSentry,
  type SimpleIcon,
} from "simple-icons";
import { formatRelativeTime } from "@/client/lib/relative-time";
import type { HubSource } from "./hubQueries";
import { isStale } from "./hubStatus";
import { fmtDay } from "./viz/format";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): a source as a
// small brand mark wherever the hub only says where a number comes from
// (KPI tiles, the line under a screen's title). Hovering, tapping or
// focusing it opens how fresh the source is: synced when, data through
// which day, and why its last run failed. Brand marks are simple-icons
// (CC0); sources without a brand get a Phosphor glyph.

/** What the mark and its note need to know about a source. Flow's and
 *  Discovery's source lists have this shape too. */
export type ChipSource = {
  id: string;
  label: string;
  lastSuccessAt: string | null;
  dataThrough: string | null;
  failing: boolean;
  /** "Hourly", "Daily": how often it runs, for when it reads stale. */
  cadence?: string;
  /** The last run's message, shown when it failed. */
  message?: string | null;
};

export function chipSource(source: HubSource): ChipSource {
  return {
    id: source.id,
    label: source.label,
    lastSuccessAt: source.lastSuccessAt,
    dataThrough: source.dataThrough,
    failing: source.lastRun?.status === "error",
    cadence: source.cadence,
    message: source.lastRun?.message ?? null,
  };
}

/** The marks of the connected ones of `sources` among `ids`, in the
 *  order of `ids`: a KPI tile's `source`. */
export function marksOf(sources: readonly HubSource[], ...ids: string[]) {
  const shown = ids.flatMap((id) => {
    const source = sources.find((entry) => entry.id === id);
    return source?.connected ? [chipSource(source)] : [];
  });
  return <ServiceIcon sources={shown} />;
}

const MARKS: Record<string, SimpleIcon | Icon> = {
  posthog: siPosthog,
  posthog_traffic: siPosthog,
  cloudflare: siCloudflare,
  search_console: siGooglesearchconsole,
  gsc_ai: siGooglesearchconsole,
  url_inspection: FileMagnifyingGlassIcon,
  bing: WindowsLogoIcon,
  bing_index: WindowsLogoIcon,
  bing_ai: WindowsLogoIcon,
  sitemap: TreeStructureIcon,
  app_store: siAppstore,
  google_play: siGoogleplay,
  crux: siGooglechrome,
  sentry: siSentry,
  paddle: siPaddle,
  revenuecat: siRevenuecat,
  insights: LightbulbIcon,
};

/** A source's mark alone, decorative (beside its name in a list). */
export function ServiceMark({
  id,
  className = "o-svc-mark",
}: {
  id: string;
  className?: string;
}) {
  const mark = MARKS[id] ?? PlugIcon;
  if ("path" in mark) {
    return (
      <svg
        viewBox="0 0 24 24"
        className={className}
        aria-hidden
        focusable="false"
      >
        <path d={mark.path} fill="currentColor" />
      </svg>
    );
  }
  const Glyph = mark;
  return <Glyph className={className} weight="fill" aria-hidden />;
}

type SourceTone = "ok" | "warn" | "bad" | "none";

/** Without a cadence, a source reads stale after two days. */
const STALE_MS = 2 * 86_400_000;

export function toneOf(source: ChipSource, now = Date.now()): SourceTone {
  if (source.failing) return "bad";
  if (!source.lastSuccessAt) return "none";
  const stale = source.cadence
    ? isStale(source.lastSuccessAt, source.cadence, now)
    : now - Date.parse(source.lastSuccessAt) > STALE_MS;
  return stale ? "warn" : "ok";
}

const TONE_WORD: Record<SourceTone, string> = {
  ok: "Up to date",
  warn: "Behind",
  bad: "Last run failed",
  none: "Waiting for its first sync",
};

function synced(source: ChipSource): string {
  return source.lastSuccessAt
    ? `Synced ${formatRelativeTime(source.lastSuccessAt)}`
    : "Not synced yet";
}

const RANK: Record<SourceTone, number> = { bad: 3, warn: 2, none: 1, ok: 0 };

/** One source's part of the note. */
function SourceNote({
  source,
  tone,
}: {
  source: ChipSource;
  tone: SourceTone;
}) {
  return (
    <section>
      <div className="o-svc-note-head">
        <ServiceMark id={source.id} />
        <b>{source.label}</b>
      </div>
      <p className="o-svc-note-state" data-tone={tone}>
        <i aria-hidden />
        {TONE_WORD[tone]}
      </p>
      <p>
        {synced(source)}
        {source.cadence ? ` · runs ${source.cadence.toLowerCase()}` : ""}
      </p>
      {source.dataThrough ? (
        <p>Data through {fmtDay(source.dataThrough.slice(0, 10))}</p>
      ) : null}
      {source.failing && source.message ? (
        <p className="o-svc-note-error">{source.message}</p>
      ) : null}
    </section>
  );
}

/** The sources behind a number as one button: the first one's mark,
 *  and a note with every one's freshness that opens on hover, tap or
 *  Enter. A dot when any of them is behind or failing. Nothing when there
 *  are none. */
export function ServiceIcon({ sources }: { sources: ChipSource[] }) {
  if (sources.length === 0) return null;
  const now = Date.now();
  const tones = sources.map((source) => toneOf(source, now));
  const worst = tones.reduce((a, b) => (RANK[b] > RANK[a] ? b : a));
  const label = sources
    .map(
      (source, index) =>
        `${source.label}: ${TONE_WORD[tones[index] ?? "none"].toLowerCase()}, ${synced(source).toLowerCase()}`,
    )
    .join("; ");
  return (
    <Popover.Root>
      <Popover.Trigger
        className="o-svc"
        data-tone={worst}
        openOnHover
        delay={120}
        closeDelay={60}
        aria-label={label}
      >
        <ServiceMark id={sources[0]?.id ?? ""} />
        {worst === "warn" || worst === "bad" ? (
          <i className="o-svc-dot" aria-hidden />
        ) : null}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={8} className="z-50">
          <Popover.Popup
            data-slot="popover-content"
            className="o-dash-note o-dialog-body o-svc-note"
          >
            {sources.map((source, index) => (
              <SourceNote
                key={source.id}
                source={source}
                tone={tones[index] ?? "none"}
              />
            ))}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
