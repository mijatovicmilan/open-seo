import { fmtInt } from "@/client/components/optic";
import type { FlowStep } from "@/server/features/hub/flow/flowModel";
import type { getFlow } from "@/serverFunctions/hub-flow";
import type { getNewErrors } from "@/serverFunctions/hub-quality";
import type { FlowStepId } from "@/types/schemas/hub-flow";
import type { HubSource } from "../hubQueries";
import { formatMoney } from "../revenue/revenueSummary";

// Seenly growth hub, dashboard overview (fork feature, see
// FORK-CHANGES.md): the headline numbers and their change against the
// range before, worked out from the shared flow and Sentry's new issues.
// overviewHealth.ts has what is missing and every source's health.

export type FlowData = Extract<
  Awaited<ReturnType<typeof getFlow>>,
  { ok: true }
>["value"];
export type NewErrors = Awaited<ReturnType<typeof getNewErrors>>;

/** Why a number is missing and what fixes it; href is an Integrations
 *  anchor ("#sources") or null when there is nothing to do. */
export type Gap = { reason: string; fix: string; href: string | null };

export type Change = {
  text: string;
  /** The arrow. */
  direction: "up" | "down" | null;
  /** Good and bad only for a real change on a fully covered range. */
  tone: "good" | "bad" | "flat";
  title: string;
};

/** The change against the previous range, or null with nothing to compare. */
export function changeOf(
  value: number | null,
  previous: number | null,
  options: { lowerIsBetter?: boolean; partial?: boolean } = {},
): Change | null {
  if (value === null || previous === null) return null;
  const partialNote = options.partial
    ? " The previous range is only partly covered, so the change reads high."
    : "";
  if (previous === 0) {
    if (value === 0) return null;
    return {
      text: "New",
      direction: null,
      tone: "flat",
      title: `None in the previous range.${partialNote}`,
    };
  }
  const percent = ((value - previous) / previous) * 100;
  const size = Math.abs(percent);
  const rounded = size.toFixed(size < 10 ? 1 : 0);
  if (Number(rounded) === 0) {
    return {
      text: "0%",
      direction: null,
      tone: "flat",
      title: `Same as the previous range (${fmtInt(previous)}).${partialNote}`,
    };
  }
  const up = percent > 0;
  const better = options.lowerIsBetter ? !up : up;
  return {
    text: `${rounded}%`,
    direction: up ? "up" : "down",
    tone: options.partial ? "flat" : better ? "good" : "bad",
    title: `${up ? "Up" : "Down"} ${rounded}% from ${fmtInt(previous)} in the previous range.${partialNote}`,
  };
}

/** One of the flow's eight steps (it always has all of them). */
export function stepOf(flow: FlowData, id: FlowStepId): FlowStep {
  const step = flow.steps.find((entry) => entry.id === id);
  if (!step) throw new Error(`The flow has no ${id} step.`);
  return step;
}

const metricOf = (step: FlowStep, key: string) =>
  step.metrics.find((metric) => metric.key === key) ?? null;

/** The flow's note when a source's data starts inside the previous range
 *  (withPartialNotes in flowModel.ts). */
const PARTIAL_NOTE =
  /^(.+) starts on (\d{4}-\d{2}-\d{2}): the previous range is only partly covered\.$/;

export const isPartial = (step: FlowStep) =>
  step.notes.some((note) => PARTIAL_NOTE.test(note));

/** "Dec 1" for a YYYY-MM-DD day. */
const dayText = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

/** The sources whose data starts inside the previous range, and since
 *  when: "Crawler data starts Nov 15". Their changes read high. */
export function partialStarts(
  flow: FlowData,
  errors: NewErrors | null,
): string[] {
  const out = new Set<string>();
  for (const step of flow.steps) {
    for (const note of step.notes) {
      const match = PARTIAL_NOTE.exec(note);
      if (match) out.add(`${match[1]} starts ${dayText(match[2] ?? "")}`);
    }
  }
  if (errors?.previousPartial) {
    out.add(`Sentry issues start ${dayText(errors.coveredFrom)}`);
  }
  return [...out];
}

/** The step's sources that give numbers, by name. */
function sourceNames(step: FlowStep, ids?: string[]): string {
  const names = step.sources
    .filter((source) => (ids ? ids.includes(source.id) : true))
    .filter((source) => source.connected && source.lastSuccessAt)
    .map((source) => source.label);
  return names.join(" and ");
}

export const SOURCE_ANCHOR: Record<string, string> = {
  search_console: "#search-console",
  bing: "#bing-webmaster",
};

/** Why one source gives nothing yet. */
function sourceGap(source: FlowStep["sources"][number]): Gap | null {
  const href = SOURCE_ANCHOR[source.id] ?? "#sources";
  if (!source.connected) {
    return {
      reason: `${source.label} is not connected.`,
      fix: `Connect ${source.label}`,
      href,
    };
  }
  if (source.lastSuccessAt) return null;
  return source.failing
    ? {
        reason: `${source.label}'s last run failed.`,
        fix: `Fix ${source.label}`,
        href,
      }
    : {
        reason: `${source.label} has not synced yet.`,
        fix: "Nothing to do: it fills in after its first run",
        href: null,
      };
}

const share = (part: number, whole: number | null) =>
  whole ? `${Math.round((part / whole) * 100)}%` : null;

export type KpiId =
  | "visitors"
  | "search"
  | "ai_search"
  | "crawlers"
  | "signups"
  | "downloads"
  | "subscriptions"
  | "errors";

export type Kpi = {
  id: KpiId;
  label: string;
  value: string | null;
  change: Change | null;
  detail: string | null;
  /** Where the number comes from. */
  source: string;
  /** Set when there is no number. */
  empty: Gap | null;
  testData: boolean;
};

const sumOrNull = (values: (number | null)[]) =>
  values.every((value) => value === null)
    ? null
    : values.reduce<number>((total, value) => total + (value ?? 0), 0);

/** The headline numbers the flow gives, in the row's order. */
export function flowKpis(flow: FlowData): Kpi[] {
  const visited = stepOf(flow, "visited");
  const shown = stepOf(flow, "shown");
  const found = stepOf(flow, "found");
  const signedUp = stepOf(flow, "signed_up");
  const store = stepOf(flow, "store");
  const paying = stepOf(flow, "paying");

  const aiVisits = visited.byChannel?.current.ai ?? 0;
  const searchClicks = (pick: "value" | "previous") =>
    sumOrNull(
      ["google_clicks", "bing_clicks"].map(
        (key) => metricOf(shown, key)?.[pick] ?? null,
      ),
    );
  const ai = metricOf(shown, "ai_impressions");
  const aiSource = shown.sources.find((source) => source.id === "gsc_ai");
  const requests = metricOf(found, "requests");
  const aiRequests = ["training", "ai_search", "user_fetch"].reduce(
    (total, kind) => total + (metricOf(found, `requests_${kind}`)?.value ?? 0),
    0,
  );
  const unknown = metricOf(signedUp, "unknown_share")?.value ?? null;
  const pageViews = sumOrNull(
    store.metrics
      .filter((metric) => metric.key.endsWith("_page_views"))
      .map((metric) => metric.value),
  );
  const money = paying.metrics.filter((metric) => metric.format === "money");
  const revenue = money[0];

  const kpi = (
    id: KpiId,
    label: string,
    step: FlowStep,
    rest: Partial<Kpi> & { number?: number | null; previous?: number | null },
  ): Kpi => {
    const { number = step.value, previous = step.previous, ...given } = rest;
    const empty = given.empty ?? step.empty;
    return {
      id,
      label,
      value: empty || number === null ? null : fmtInt(number),
      change: empty
        ? null
        : changeOf(number, previous, { partial: isPartial(step) }),
      detail: empty ? null : (given.detail ?? null),
      source: given.source ?? sourceNames(step),
      empty,
      testData: step.testData,
    };
  };

  return [
    kpi("visitors", "Sessions", visited, {
      detail: visited.value
        ? `${share(aiVisits, visited.value)} from AI assistants`
        : null,
    }),
    kpi("search", "Search clicks", shown, {
      number: searchClicks("value"),
      previous: searchClicks("previous"),
      detail: `${fmtInt(shown.value)} impressions`,
      source: sourceNames(shown, ["search_console", "bing"]),
    }),
    kpi("ai_search", "AI search impressions", shown, {
      number: ai?.value ?? null,
      previous: ai?.previous ?? null,
      detail: "Google AI Overviews and AI Mode",
      source: aiSource?.label ?? "Search Console",
      empty:
        shown.empty ??
        (aiSource ? sourceGap(aiSource) : null) ??
        (ai?.value == null
          ? {
              reason: "Google AI search figures are not read yet.",
              fix: "Connect Google AI search",
              href: "#sources",
            }
          : null),
    }),
    kpi("crawlers", "Crawler requests", found, {
      number: requests?.value ?? null,
      previous: requests?.previous ?? null,
      detail: requests?.value
        ? `${share(aiRequests, requests.value)} from AI crawlers`
        : null,
    }),
    kpi("signups", "Signups", signedUp, {
      detail:
        unknown !== null && signedUp.value
          ? `${Math.round(unknown * 100)}% from an unknown source`
          : null,
    }),
    kpi("downloads", "Store downloads", store, {
      detail:
        pageViews !== null ? `${fmtInt(pageViews)} product page views` : null,
    }),
    kpi("subscriptions", "New subscriptions", paying, {
      detail:
        revenue?.value != null && revenue.currency
          ? `${formatMoney(revenue.value, revenue.currency)} revenue${money.length > 1 ? ` (+${money.length - 1} more currencies)` : ""}`
          : null,
    }),
  ];
}

/** Sentry's new issues, or why there are none to show. `failed`: the
 *  numbers or the sources could not be loaded. */
export function errorsKpi(
  errors: NewErrors | null,
  sentry: HubSource | null,
  failed = false,
): Kpi {
  const base = {
    id: "errors" as const,
    label: "New errors",
    source: "Sentry",
    testData: false,
  };
  const empty: Gap | null = failed
    ? {
        reason: "New errors could not be loaded.",
        fix: "Reload the page to try again",
        href: null,
      }
    : !sentry || !sentry.enabled
      ? {
          reason: "Sentry is not connected.",
          fix: "Connect Sentry",
          href: "#sources",
        }
      : sentry.needs[0]
        ? {
            reason: sentry.needs[0].message,
            fix: sentry.needs[0].message,
            href: sentry.needs[0].href ?? "#sources",
          }
        : !sentry.lastSuccessAt
          ? sentry.lastRun?.status === "error"
            ? {
                reason: `Sentry's last run failed: ${sentry.lastRun.message ?? "unknown error"}`,
                fix: "Fix Sentry",
                href: "#sources",
              }
            : {
                reason: "Sentry has not synced yet.",
                fix: "Nothing to do: it fills in after its first run",
                href: null,
              }
          : null;
  if (empty || !errors) {
    return { ...base, value: null, change: null, detail: null, empty };
  }
  const value = errors.web.current + errors.api.current + errors.app.current;
  const previous =
    errors.web.previous + errors.api.previous + errors.app.previous;
  // The API is named only when it has a backend project with errors.
  const api =
    errors.api.current + errors.api.previous > 0
      ? `, ${fmtInt(errors.api.current)} in the API`
      : "";
  return {
    ...base,
    value: fmtInt(value),
    change: changeOf(value, previous, {
      lowerIsBetter: true,
      partial: errors.previousPartial,
    }),
    detail: `${fmtInt(errors.web.current)} on the site${api}, ${fmtInt(errors.app.current)} in the app`,
    empty: null,
  };
}
