import { sort } from "remeda";
import type { InsightCandidate, InsightStatus } from "./insightRules";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): an
// insight's lifecycle. A run updates known keys in place (the owner's
// choice kept), marks the ones whose condition cleared, and adds new ones
// best value per effort first while the week has slots; reading derives
// where each stands (snoozes that ran out, expiry when nobody looked).

const DAY_MS = 86_400_000;

/** What an insight is worth per unit of effort: the inbox's order. */
export const rank = (insight: { value: number; effort: number }) =>
  insight.value / Math.max(1, insight.effort);

/** New insights shown per rolling week; the rest wait for the next slots. */
export const WEEKLY_CAP = 15;
/** A new insight nobody looked at for this long leaves the inbox. */
export const EXPIRE_DAYS = 14;

export type StoredInsight = {
  id: string;
  key: string;
  status: InsightStatus;
  firstSeenAt: string;
  clearedAt: string | null;
  snoozedUntil: string | null;
};

export type InsightPlan = {
  insert: InsightCandidate[];
  /** `reopen`: the condition came back after it cleared; it starts new. */
  update: { id: string; candidate: InsightCandidate; reopen: boolean }[];
  /** Ids whose condition cleared. */
  clear: string[];
  /** Candidates waiting for next week's slots. */
  held: number;
};

/** What a run writes: known keys are updated in place (the owner's status
 *  kept), cleared conditions marked, and new ones added best first while
 *  the week has slots. */
export function planInsights(
  candidates: readonly InsightCandidate[],
  stored: readonly StoredInsight[],
  now: Date,
): InsightPlan {
  const byKey = new Map(stored.map((row) => [row.key, row]));
  const weekAgo = new Date(now.getTime() - 7 * DAY_MS).toISOString();
  const firing = new Set(candidates.map((candidate) => candidate.key));
  // Whatever the owner did with them: clearing the inbox does not refill it.
  // One that went away by itself before anyone acted on it gives its slot back.
  const withdrewUntouched = (row: StoredInsight) =>
    (row.clearedAt !== null || !firing.has(row.key)) &&
    (row.status === "new" || row.status === "seen");
  let shown = stored.filter(
    (row) => row.firstSeenAt >= weekAgo && !withdrewUntouched(row),
  ).length;
  const plan: InsightPlan = { insert: [], update: [], clear: [], held: 0 };

  for (const candidate of sort([...candidates], (a, b) => rank(b) - rank(a))) {
    const row = byKey.get(candidate.key);
    if (row && (!row.clearedAt || row.status === "dismissed")) {
      plan.update.push({ id: row.id, candidate, reopen: false });
    } else if (shown >= WEEKLY_CAP) {
      plan.held += 1;
    } else {
      shown += 1;
      if (row) plan.update.push({ id: row.id, candidate, reopen: true });
      else plan.insert.push(candidate);
    }
  }
  for (const row of stored) {
    if (!row.clearedAt && !firing.has(row.key)) plan.clear.push(row.id);
  }
  return plan;
}

/** Where an insight stands for the owner. Cleared conditions are resolved
 *  (the owner marked it done) or withdrawn (it went away by itself). */
export type InsightState =
  | "new"
  | "seen"
  | "snoozed"
  | "done"
  | "dismissed"
  | "resolved"
  | "withdrawn"
  | "expired";

export function insightState(row: StoredInsight, now: Date): InsightState {
  if (row.status === "dismissed") return "dismissed";
  if (row.clearedAt) return row.status === "done" ? "resolved" : "withdrawn";
  if (row.status === "snoozed") {
    return row.snoozedUntil && row.snoozedUntil > now.toISOString()
      ? "snoozed"
      : "seen";
  }
  if (
    row.status === "new" &&
    now.getTime() - Date.parse(row.firstSeenAt) > EXPIRE_DAYS * DAY_MS
  ) {
    return "expired";
  }
  return row.status;
}
