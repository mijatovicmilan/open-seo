import { sort } from "remeda";
import { formatRelativeTime } from "@/client/lib/relative-time";
import type { HubSource } from "../hubQueries";
import { isStale, sourceAnchor } from "../hubStatus";
import type { Flow } from "../flow/flowQueries";
import { SOURCE_ANCHOR, stepOf } from "./overviewModel";

// Seenly growth hub, dashboard overview (fork feature, see
// FORK-CHANGES.md): how complete the data is. What is missing to see the
// whole flow, the owner's steps first, and every source's health.

export type ChecklistItem = {
  key: string;
  title: string;
  detail: string;
  /** Integrations anchor or app path; null: nothing to do but wait. */
  href: string | null;
  /** todo: the owner can act; waiting: it comes by itself; optional:
   *  only if the product needs it. */
  kind: "todo" | "waiting" | "optional";
};

const KIND_ORDER: Record<ChecklistItem["kind"], number> = {
  todo: 0,
  waiting: 1,
  optional: 2,
};

const STORE_IDS = new Set(["app_store", "google_play"]);

/** What is missing to see the whole flow, the owner's steps first. */
export function checklist(flow: Flow, sources: HubSource[]): ChecklistItem[] {
  const items: ChecklistItem[] = [];
  const add = (item: ChecklistItem) => {
    const same = items.find(
      (entry) => entry.title === item.title && entry.href === item.href,
    );
    if (!same) items.push(item);
  };

  for (const step of flow.steps) {
    if (!step.empty || step.id === "store") continue;
    add({
      key: `step:${step.id}`,
      title: step.empty.fix,
      detail: `${step.label}: ${step.empty.reason}`,
      href: step.empty.href,
      kind: step.empty.href ? "todo" : "waiting",
    });
  }

  const clicked = stepOf(flow, "clicked");
  if (!clicked.empty && clicked.fallback) {
    add({
      key: "click_id",
      title: "No website clicks with a tracking ID yet",
      detail:
        "Seenly can count signups. To identify a signup’s source, it needs a website click and a signup with the same click_id. Direct signups can have no website click.",
      href: "#attribution",
      kind: "waiting",
    });
  }

  const sandboxed = sources.find((source) => source.enabled && source.testData);
  if (stepOf(flow, "paying").testData && sandboxed) {
    add({
      key: "test_data",
      title: `Connect ${sandboxed.label}'s live key`,
      detail: `${sandboxed.label} reads its sandbox, so subscriptions and revenue are test data.`,
      href: `#${sourceAnchor(sandboxed.id)}`,
      kind: "todo",
    });
  }

  // Every source that waits for a setting or fails, unless a step above
  // already names it; a store that only waits for its first reports.
  for (const source of sources) {
    if (!source.enabled) continue;
    if (items.some((item) => item.detail.includes(`${source.label}:`))) {
      continue;
    }
    const need = source.needs[0];
    if (need) {
      add({
        key: `source:${source.id}`,
        title: need.message,
        detail: `${source.label} needs it.`,
        href: need.href ?? `#${sourceAnchor(source.id)}`,
        kind: "todo",
      });
    } else if (source.lastRun?.status === "error") {
      add({
        key: `source:${source.id}`,
        title: `Fix ${source.label}`,
        detail: source.lastRun.message ?? "Its last run failed.",
        href: `#${sourceAnchor(source.id)}`,
        kind: "todo",
      });
    } else if (STORE_IDS.has(source.id) && !source.dataThrough) {
      add({
        key: `source:${source.id}`,
        title: `${source.label}: reports pending`,
        detail:
          source.lastRun?.message ??
          "The store has not delivered its first reports yet. They arrive by themselves.",
        href: null,
        kind: "waiting",
      });
    }
  }
  // Without any store: only needed when the product has an app.
  if (!sources.some((source) => STORE_IDS.has(source.id) && source.enabled)) {
    add({
      key: "store",
      title: "Connect App Store Connect or Google Play",
      detail:
        "Only if the product has an app: product page views and downloads, by source.",
      href: "#sources",
      kind: "optional",
    });
  }

  // Stable: within a kind, the flow's order.
  return sort(items, (a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
}

export type HealthStatus =
  | "failing"
  | "setup"
  | "stale"
  | "waiting"
  | "ok"
  | "off";

export type SourceHealth = {
  id: string;
  label: string;
  status: HealthStatus;
  text: string;
  /** Where to act on it; null when there is nothing to do. */
  href: string | null;
  /** The hub connector Refresh now runs; null for Search Console and
   *  Bing, which sync on their own, or a source that cannot run yet. */
  refresh: HubSource["id"] | null;
  /** Reads a billing sandbox. */
  testData: boolean;
};

export const HEALTH_LABEL: Record<HealthStatus, string> = {
  failing: "Failing",
  setup: "Needs setup",
  stale: "Stale",
  waiting: "Waiting",
  ok: "Connected",
  off: "Not connected",
};

const HEALTH_ORDER: HealthStatus[] = [
  "failing",
  "setup",
  "stale",
  "waiting",
  "ok",
  "off",
];

function freshness(lastSuccessAt: string, dataThrough: string | null) {
  return `Synced ${formatRelativeTime(lastSuccessAt)}${dataThrough ? ` · data through ${dataThrough}` : ""}`;
}

function health(input: {
  id: string;
  label: string;
  description: string;
  enabled: boolean;
  need: { message: string; href: string | null } | null;
  failing: string | null;
  /** The last successful run's own words ("Waiting for Apple's first
   *  daily reports", "12 issues in 14 days"). */
  message: string | null;
  lastSuccessAt: string | null;
  dataThrough: string | null;
  cadence: string;
  href: string;
  now: number;
}): Omit<SourceHealth, "refresh" | "testData"> {
  const { id, label, href } = input;
  if (!input.enabled) {
    return { id, label, status: "off", text: input.description, href };
  }
  if (input.need) {
    return {
      id,
      label,
      status: "setup",
      text: input.need.message,
      href: input.need.href ?? href,
    };
  }
  if (input.failing !== null) {
    return {
      id,
      label,
      status: "failing",
      text: `${input.failing}${input.lastSuccessAt ? ` · ${freshness(input.lastSuccessAt, input.dataThrough)}` : ""}`,
      href,
    };
  }
  if (!input.lastSuccessAt) {
    return {
      id,
      label,
      status: "waiting",
      text: `Not synced yet · ${input.cadence.toLowerCase()}`,
      href: null,
    };
  }
  const stale = isStale(input.lastSuccessAt, input.cadence, input.now);
  return {
    id,
    label,
    status: stale ? "stale" : "ok",
    text: `${freshness(input.lastSuccessAt, input.dataThrough)}${input.message ? ` · last run: ${input.message}` : ""}`,
    href: stale ? href : null,
  };
}

const CONNECTION_DESCRIPTION: Record<string, string> = {
  search_console:
    "Google search clicks, impressions and queries for every page.",
  bing: "Bing search clicks and impressions, and its index state.",
};

/** How many rows sourceHealth will list, known before the flow lands, so
 *  the panel's ghost holds the final height. */
export function sourceRowCount(sources: HubSource[]): number {
  return (
    sources.filter((source) => source.available).length +
    Object.keys(CONNECTION_DESCRIPTION).length
  );
}

/** Every source with its status, problems first. Search Console and Bing
 *  come from the flow (they are app connections, not hub connectors). */
export function sourceHealth(
  sources: HubSource[],
  flow: Flow | null,
  now = Date.now(),
): SourceHealth[] {
  const rows: SourceHealth[] = sources
    .filter((source) => source.available)
    .map((source) => {
      const run = source.lastRun;
      const row = health({
        id: source.id,
        label: source.label,
        description: source.description,
        enabled: source.enabled,
        need: source.needs[0]
          ? {
              message: source.needs[0].message,
              href: source.needs[0].href ?? null,
            }
          : null,
        failing:
          run?.status === "error"
            ? `Last run failed: ${run.message ?? "unknown error"}`
            : null,
        message: run?.status === "ok" ? run.message : null,
        lastSuccessAt: source.lastSuccessAt,
        dataThrough: source.dataThrough,
        cadence: source.cadence,
        href: `#${sourceAnchor(source.id)}`,
        now,
      });
      return {
        ...row,
        refresh:
          source.enabled &&
          source.needs.length === 0 &&
          source.cadence !== "On upload"
            ? source.id
            : null,
        testData: source.enabled && source.testData,
      };
    });
  const shown = flow ? stepOf(flow, "shown") : null;
  for (const source of shown?.sources ?? []) {
    if (!(source.id in CONNECTION_DESCRIPTION)) continue;
    rows.push({
      ...health({
        id: source.id,
        label: source.label,
        description: CONNECTION_DESCRIPTION[source.id] ?? "",
        enabled: source.connected,
        need: null,
        failing: source.failing
          ? "The last sync failed; its card in Integrations says why"
          : null,
        message: null,
        lastSuccessAt: source.lastSuccessAt,
        dataThrough: source.dataThrough,
        cadence: "Daily",
        href: SOURCE_ANCHOR[source.id] ?? "#sources",
        now,
      }),
      refresh: null,
      testData: false,
    });
  }
  return sort(
    rows,
    (a, b) => HEALTH_ORDER.indexOf(a.status) - HEALTH_ORDER.indexOf(b.status),
  );
}
