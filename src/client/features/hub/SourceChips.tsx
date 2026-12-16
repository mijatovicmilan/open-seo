import type { ReactNode } from "react";
import { Popover } from "@base-ui/react/popover";
import { formatRelativeTime } from "@/client/lib/relative-time";
import type { HubSource } from "./hubQueries";
import { isStale } from "./hubStatus";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): the line under
// every hub screen's title. One chip per source the screen reads (a status
// dot, the name and how long ago it synced); with more than a few, or on a
// narrow screen, one "N sources" chip stands for them all. Either opens
// every source's freshness. Always one line: it never wraps or truncates.

/** What a chip needs to know about a source. */
export type ChipSource = {
  id: string;
  label: string;
  lastSuccessAt: string | null;
  dataThrough: string | null;
  failing: boolean;
  /** "Hourly", "Daily": how often it runs, for when it reads stale. */
  cadence?: string;
};

/** Sources shown one chip each on a wide screen; more collapse to one. */
const INLINE = 4;
/** Without a cadence, a source reads stale after two days. */
const STALE_MS = 2 * 86_400_000;

type Tone = "ok" | "warn" | "bad" | "none";

export function chipSource(source: HubSource): ChipSource {
  return {
    id: source.id,
    label: source.label,
    lastSuccessAt: source.lastSuccessAt,
    dataThrough: source.dataThrough,
    failing: source.lastRun?.status === "error",
    cadence: source.cadence,
  };
}

function toneOf(source: ChipSource, now: number): Tone {
  if (source.failing) return "bad";
  if (!source.lastSuccessAt) return "none";
  const stale = source.cadence
    ? isStale(source.lastSuccessAt, source.cadence, now)
    : now - Date.parse(source.lastSuccessAt) > STALE_MS;
  return stale ? "warn" : "ok";
}

/** "Dec 16" for a "2026-12-16" day. */
function day(value: string): string {
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function detail(source: ChipSource): string {
  return [
    source.lastSuccessAt
      ? `Synced ${formatRelativeTime(source.lastSuccessAt)}`
      : "Not synced yet",
    source.failing ? "last run failed" : null,
    source.dataThrough ? `data through ${day(source.dataThrough)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function when(source: ChipSource): string {
  if (source.lastSuccessAt) return formatRelativeTime(source.lastSuccessAt);
  return source.failing ? "failed" : "waiting";
}

/** `sources` undefined while they load: a ghost holds the line. `period`
 *  goes before the chips (Flow's compared ranges). */
export function SourceChips({
  sources,
  period,
}: {
  sources: ChipSource[] | undefined;
  period?: ReactNode;
}) {
  if (!sources) {
    // The chips' shape, after the period's when there is one, so the line
    // wraps as the loaded one will.
    return (
      <span className="o-hubsrc-row" aria-hidden>
        {period ? <span className="o-hubsrc-period">{period}</span> : null}
        <span className="o-ghost" style={{ width: 150, height: 24 }} />
      </span>
    );
  }
  if (sources.length === 0 && !period) return null;
  const now = Date.now();
  const tones = sources.map((source) => toneOf(source, now));
  const worst: Tone = tones.includes("bad")
    ? "bad"
    : tones.includes("warn")
      ? "warn"
      : tones.includes("ok")
        ? "ok"
        : "none";
  const behind = tones.filter((tone) => tone === "bad" || tone === "warn");
  const only = sources.length === 1 ? sources[0] : undefined;
  const summary = only
    ? `${only.label}: ${detail(only)}`
    : behind.length > 0
      ? `${sources.length} sources, ${behind.length} behind`
      : `${sources.length} sources, all up to date`;
  return (
    <span
      className="o-hubsrc-row"
      data-n={sources.length > INLINE ? "many" : sources.length}
    >
      {period ? <span className="o-hubsrc-period">{period}</span> : null}
      {sources.length > 0 ? (
        <Popover.Root>
          <Popover.Trigger
            className="o-hubsrc-hit"
            aria-label={`Data sources: ${summary}`}
          >
            <span className="o-hubsrc-each">
              {sources.map((source, index) => (
                <span
                  key={source.id}
                  className="o-hubsrc"
                  data-tone={tones[index]}
                >
                  <i className="o-hubsrc-dot" aria-hidden />
                  <span className="o-hubsrc-name">{source.label}</span>
                  <span className="o-hubsrc-when">{when(source)}</span>
                </span>
              ))}
            </span>
            <span className="o-hubsrc o-hubsrc-all" data-tone={worst}>
              <i className="o-hubsrc-dot" aria-hidden />
              <span className="o-hubsrc-name">
                {sources.length} {sources.length === 1 ? "source" : "sources"}
              </span>
              <span className="o-hubsrc-when">
                {behind.length > 0 ? `${behind.length} behind` : "up to date"}
              </span>
            </span>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner sideOffset={6} align="start" className="z-50">
              <Popover.Popup
                data-slot="popover-content"
                className="o-dash-note o-dialog-body o-hubsrc-pop"
              >
                <ul>
                  {sources.map((source, index) => (
                    <li key={source.id} data-tone={tones[index]}>
                      <i className="o-hubsrc-dot" aria-hidden />
                      <span>
                        <b>{source.label}</b>
                        <span>
                          {detail(source)}
                          {source.cadence ? ` · ${source.cadence}` : ""}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      ) : null}
    </span>
  );
}
