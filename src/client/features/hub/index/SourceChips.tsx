import { useQuery } from "@tanstack/react-query";
import { InfoTip } from "@/client/features/dashboard/parts";
import { formatRelativeTime } from "@/client/lib/relative-time";
import { connectorsInArea, type HubArea } from "@/shared/hubConnectors";
import { freshnessText } from "../HubFreshness";
import { hubSourcesOptions, sourceStatus, type HubSource } from "../hubQueries";

// Seenly growth hub, Crawlers and Index (fork feature, see FORK-CHANGES.md):
// the line under a hub screen's title as one small chip per connected
// source: a status dot, the source and how long ago it synced. The full
// freshness (last run, newest day, cadence) sits behind the (i).

function Chip({ source }: { source: HubSource }) {
  const status = sourceStatus(source);
  const failed = source.lastRun?.status === "error";
  const when = source.lastSuccessAt
    ? formatRelativeTime(source.lastSuccessAt)
    : failed
      ? "failed"
      : "waiting";
  return (
    <span className="o-hubsrc" data-tone={status.tone ?? "none"}>
      <i className="o-hubsrc-dot" aria-hidden />
      <span className="o-hubsrc-name">{source.label}</span>
      <span className="o-hubsrc-when">{when}</span>
      <InfoTip label={`About ${source.label}`}>
        <p>
          <b>{source.label}</b>: {status.label.toLowerCase()}.
        </p>
        <p>{freshnessText(source)}.</p>
        <p>{source.cadence}.</p>
      </InfoTip>
    </span>
  );
}

/** The area's connected sources as chips; nothing until one is connected,
 *  so the screen's description shows instead. */
export function useSourceChips(projectId: string, area: HubArea) {
  const query = useQuery(hubSourcesOptions(projectId));
  if (!query.data) {
    // Holds the row's height, so nothing moves when the chips land.
    return (
      <span className="o-hubsrc-row" aria-hidden>
        <span className="o-ghost" style={{ width: 180, height: 24 }} />
      </span>
    );
  }
  const sources = query.data.sources;
  const ids: readonly string[] = connectorsInArea(area);
  const connected = sources.filter(
    (source) => ids.includes(source.id) && source.connected,
  );
  if (connected.length === 0) return undefined;
  return (
    <span className="o-hubsrc-row">
      {connected.map((source) => (
        <Chip key={source.id} source={source} />
      ))}
    </span>
  );
}
