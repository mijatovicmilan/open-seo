import { db } from "@/db";
import { hubRuns } from "@/db/schema";
import { gte } from "drizzle-orm";
import { isDryOutbound } from "@/server/lib/dryOutbound";
import type { HubConnectorId, HubRunTrigger } from "@/shared/hubConnectors";
import { HUB_CONNECTORS, hubConnector } from "../connectors";
import { HubRepository } from "../repositories/HubRepository";
import { HubSetupError, type HubCadence } from "../types";
import {
  HubConnectorService,
  type PreparedConnector,
} from "./HubConnectorService";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): the one runner.
// The 5-minute cron calls tick(); each connector's cadence names the slot
// a run belongs to, and a slot runs once per project (hub_runs is unique
// on project, connector and tick). A tick starts a bounded number of runs;
// slots it leaves open run on the next ticks, which spreads the hour's
// work. Every run is logged, its error included.

const MAX_RUNS_PER_TICK = 6;
// A run still marked running after this is taken as dead (the Worker was
// stopped); "Refresh now" may start another.
const RUN_STALE_MS = 10 * 60_000;
const RUN_LOG_DAYS = 30;
const MAX_MESSAGE = 500;

/** The slot a scheduled run at `now` belongs to; null when not due. */
function slotFor(cadence: HubCadence, now: Date): string | null {
  const iso = now.toISOString();
  switch (cadence.every) {
    case "tick": {
      const minute = Math.floor(now.getUTCMinutes() / 5) * 5;
      return `${iso.slice(0, 14)}${String(minute).padStart(2, "0")}`;
    }
    case "hour":
      return iso.slice(0, 13);
    case "day":
      return now.getUTCHours() >= (cadence.afterHourUtc ?? 0)
        ? iso.slice(0, 10)
        : null;
    case "manual":
      return null;
  }
}

function errorMessage(error: unknown): string {
  const text =
    error instanceof HubSetupError || error instanceof Error
      ? error.message
      : String(error);
  return text.slice(0, MAX_MESSAGE);
}

/** Runs one prepared connector in `tick`. "skipped" when the slot already
 *  ran. */
async function execute(
  prepared: PreparedConnector,
  slot: string,
  trigger: HubRunTrigger,
): Promise<{ status: "ok" | "error" | "skipped"; message: string | null }> {
  const { def, project } = prepared;
  const runId = crypto.randomUUID();
  const claimed = await HubRepository.claimRun({
    id: runId,
    projectId: project.id,
    connector: def.id,
    tick: slot,
    trigger,
    startedAt: new Date().toISOString(),
  });
  if (!claimed) return { status: "skipped", message: null };
  try {
    const result = await def.run({
      project,
      config: prepared.config,
      secret: prepared.secret,
      state: prepared.row?.state
        ? (JSON.parse(prepared.row.state) as unknown)
        : null,
      saveState: (next) =>
        HubRepository.saveState(
          project.id,
          def.id,
          next === null || next === undefined ? null : JSON.stringify(next),
        ),
      now: new Date(),
      trigger,
      dryOutbound: await isDryOutbound(),
    });
    const message = result.message?.slice(0, MAX_MESSAGE) ?? null;
    await HubRepository.finishRun(runId, {
      status: "ok",
      rowsWritten: result.rowsWritten ?? null,
      dataThrough: result.dataThrough ?? null,
      message,
    });
    return { status: "ok", message };
  } catch (error) {
    const message = errorMessage(error);
    if (!(error instanceof HubSetupError)) {
      console.error(`[hub] ${def.id} failed for project ${project.id}:`, error);
    }
    await HubRepository.finishRun(runId, { status: "error", message });
    return { status: "error", message };
  }
}

/** The scheduled pass, from the 5-minute cron. */
async function runDue(now = new Date()) {
  const since = new Date(now.getTime() - 25 * 3_600_000).toISOString();
  const [projects, rows, recent] = await Promise.all([
    HubRepository.listActiveProjects(),
    HubRepository.listConnectorRows(),
    db
      .select({
        projectId: hubRuns.projectId,
        connector: hubRuns.connector,
        tick: hubRuns.tick,
      })
      .from(hubRuns)
      .where(gte(hubRuns.startedAt, since)),
  ]);
  const ran = new Set(
    recent.map((run) => `${run.projectId}|${run.connector}|${run.tick}`),
  );
  const summary = { started: 0, ok: 0, failed: 0 };

  for (const def of HUB_CONNECTORS) {
    const slot = slotFor(def.cadence, now);
    if (!slot || !def.available) continue;
    for (const project of projects) {
      if (summary.started >= MAX_RUNS_PER_TICK) break;
      if (ran.has(`${project.id}|${def.id}|${slot}`)) continue;
      const row =
        rows.find(
          (entry) =>
            entry.projectId === project.id && entry.connector === def.id,
        ) ?? null;
      if (!(row ? row.enabled : def.defaultOn)) continue;
      const prepared = await HubConnectorService.prepare(def, project, row);
      // Not set up: nothing to log until it is.
      if (prepared.needs.length > 0) continue;
      const result = await execute(prepared, slot, "schedule");
      if (result.status === "skipped") continue;
      summary.started += 1;
      if (result.status === "ok") summary.ok += 1;
      else summary.failed += 1;
    }
  }

  if (now.getUTCHours() === 4 && now.getUTCMinutes() < 5) {
    await HubRepository.pruneRuns(
      new Date(now.getTime() - RUN_LOG_DAYS * 86_400_000).toISOString(),
    );
  }
  return summary;
}

/** "Refresh now": runs the connector at once, outside its cadence. */
async function runNow(projectId: string, connector: HubConnectorId) {
  const def = hubConnector(connector);
  const project = await HubRepository.getProject(projectId);
  if (!project) return { ok: false as const, message: "Project not found." };
  const rows = await HubRepository.listProjectConnectorRows(projectId);
  const row = rows.find((entry) => entry.connector === connector) ?? null;
  const prepared = await HubConnectorService.prepare(def, project, row);
  if (!prepared.active) {
    return { ok: false as const, message: `${def.label} is not connected.` };
  }
  const [need] = prepared.needs;
  if (need) return { ok: false as const, message: need.message };
  const last = await HubRepository.latestRun(projectId, connector);
  if (
    last?.status === "running" &&
    Date.now() - Date.parse(last.startedAt) < RUN_STALE_MS
  ) {
    return { ok: false as const, message: `${def.label} is already running.` };
  }
  // The slot follows the run log, not the clock: two clicks at once share
  // it (one runs), while a click after a run finished gets a new one. A
  // per-minute slot turned away a click made just after a quick run.
  const slot = `m:${last?.id ?? "first"}`;
  const result = await execute(prepared, slot, "manual");
  if (result.status === "skipped") {
    return { ok: false as const, message: `${def.label} is already running.` };
  }
  return result.status === "ok"
    ? { ok: true as const, message: result.message }
    : { ok: false as const, message: result.message ?? "The run failed." };
}

export const HubRunner = { tick: runDue, runNow } as const;
