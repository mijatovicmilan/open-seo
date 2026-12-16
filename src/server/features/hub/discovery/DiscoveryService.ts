import { sort } from "remeda";
import { z } from "zod";
import type { DiscoveryRange } from "@/types/schemas/hub-discovery";
import { HubRepository } from "../repositories/HubRepository";
import { HubSetupError } from "../types";
import { loadPage } from "./discoveryPage";
import { loadPages } from "./discoveryPages";
import { loadPrevious } from "./discoveryPrevious";
import { insightState, rank, type InsightState } from "./insightLifecycle";
import type { InsightEvidence } from "./insightRules";
import { InsightsRepository, type InsightRow } from "./InsightsRepository";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): the
// Discovery screen and the page_discovery MCP tool: the joined page rows,
// one page's drawer, and the inbox with the owner's choices.

const SNOOZE_DAYS = 7;
const CLOSED_DAYS = 30;
const CLOSED_LIMIT = 50;
const DAY_MS = 86_400_000;

const evidenceSchema = z.object({
  sources: z.array(z.string()),
  facts: z.array(
    z.object({ label: z.string(), value: z.union([z.string(), z.number()]) }),
  ),
  pages: z.array(z.object({ path: z.string(), value: z.number() })).optional(),
});

function parseEvidence(text: string | null): InsightEvidence {
  try {
    const parsed = evidenceSchema.safeParse(JSON.parse(text ?? "null"));
    if (parsed.success) return parsed.data;
  } catch {
    // Stored by the rules as JSON; anything else shows no evidence.
  }
  return { sources: [], facts: [] };
}

async function projectOf(projectId: string) {
  const project = await HubRepository.getProject(projectId);
  if (!project) throw new HubSetupError("Project not found.");
  return project;
}

async function getPages(projectId: string, days: DiscoveryRange) {
  const project = await projectOf(projectId);
  const data = await loadPages(project, days, new Date());
  // Each page's totals in the period before, for the table's changes.
  const paths = data.pages.map((page) => page.path);
  return { ...data, previous: await loadPrevious(project, data.range, paths) };
}

async function getPage(input: {
  projectId: string;
  path: string;
  days: DiscoveryRange;
  change: string | null;
}) {
  return loadPage({
    project: await projectOf(input.projectId),
    path: input.path,
    days: input.days,
    change: input.change,
    now: new Date(),
  });
}

export type InboxInsight = Omit<InsightRow, "evidence" | "projectId"> & {
  state: InsightState;
  evidence: InsightEvidence;
};

const OPEN: ReadonlySet<InsightState> = new Set(["new", "seen"]);

const closedAt = (row: InboxInsight) =>
  row.clearedAt ?? row.statusChangedAt ?? row.lastSeenAt;

/** Open insights best value per effort first, then snoozed, then the ones
 *  closed in the last 30 days. */
async function getInbox(projectId: string, now = new Date()) {
  const [rows, lastRun] = await Promise.all([
    InsightsRepository.list(projectId),
    HubRepository.latestRun(projectId, "insights", "ok"),
  ]);
  const insights: InboxInsight[] = rows.map(
    ({ evidence, projectId: _project, ...row }) => ({
      ...row,
      state: insightState(row, now),
      evidence: parseEvidence(evidence),
    }),
  );
  const since = new Date(now.getTime() - CLOSED_DAYS * DAY_MS).toISOString();
  return {
    lastRunAt: lastRun?.finishedAt ?? null,
    open: sort(
      insights.filter((row) => OPEN.has(row.state)),
      (a, b) => rank(b) - rank(a) || b.lastSeenAt.localeCompare(a.lastSeenAt),
    ),
    snoozed: insights.filter((row) => row.state === "snoozed"),
    closed: sort(
      insights.filter(
        (row) =>
          !OPEN.has(row.state) &&
          row.state !== "snoozed" &&
          closedAt(row) >= since,
      ),
      (a, b) => closedAt(b).localeCompare(closedAt(a)),
    ).slice(0, CLOSED_LIMIT),
  };
}

/** Done, dismissed (with a reason), snoozed for a week, or back in the
 *  inbox. */
async function actOnInsight(input: {
  projectId: string;
  id: string;
  action: "done" | "dismiss" | "snooze" | "reopen";
  reason?: string;
}) {
  const now = new Date();
  const patch =
    input.action === "done"
      ? { status: "done" as const, snoozedUntil: null, dismissReason: null }
      : input.action === "dismiss"
        ? {
            status: "dismissed" as const,
            snoozedUntil: null,
            dismissReason: input.reason?.trim() || null,
          }
        : input.action === "snooze"
          ? {
              status: "snoozed" as const,
              snoozedUntil: new Date(
                now.getTime() + SNOOZE_DAYS * DAY_MS,
              ).toISOString(),
              dismissReason: null,
            }
          : {
              status: "seen" as const,
              snoozedUntil: null,
              dismissReason: null,
            };
  const found = await InsightsRepository.setStatus(input.projectId, input.id, {
    ...patch,
    nowIso: now.toISOString(),
  });
  if (!found) throw new HubSetupError("That insight is gone.");
}

async function markSeen(projectId: string, ids: readonly string[]) {
  await InsightsRepository.markSeen(projectId, ids, new Date().toISOString());
}

export const DiscoveryService = {
  getPages,
  getPage,
  getInbox,
  actOnInsight,
  markSeen,
} as const;
