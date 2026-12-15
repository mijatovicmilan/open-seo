import { describe, expect, it } from "vitest";
import type { FlowStep } from "@/server/features/hub/flow/flowModel";
import { FLOW_STEPS, KEY_EVENTS_UNIT } from "@/types/schemas/hub-flow";
import type { HubSource } from "../hubQueries";
import { checklist, sourceHealth } from "./overviewHealth";
import { changeOf, flowKpis, type FlowData } from "./overviewModel";

function step(over: Partial<FlowStep> & Pick<FlowStep, "id">): FlowStep {
  return {
    label: over.id,
    unit: "",
    value: 0,
    previous: 0,
    metrics: [],
    byChannel: null,
    toNext: null,
    sources: [],
    empty: null,
    notes: [],
    testData: false,
    partial: false,
    fallback: false,
    ...over,
  };
}

function flow(...steps: FlowStep[]): FlowData {
  const range = null;
  const ranges = {
    crawls: range,
    visits: range,
    google: range,
    bing: range,
    ai: range,
  };
  return {
    projectId: "p",
    path: null,
    days: 28,
    generatedAt: "2026-12-15T12:00:00.000Z",
    ranges: { timeZone: "UTC", current: ranges, previous: ranges },
    steps: FLOW_STEPS.map(
      (id) => steps.find((entry) => entry.id === id) ?? step({ id }),
    ),
    pages: [],
  };
}

function source(over: Partial<HubSource> & Pick<HubSource, "id">): HubSource {
  return {
    area: "core",
    label: over.id,
    description: `What ${over.id} adds.`,
    cadence: "Hourly",
    available: true,
    enabled: true,
    connected: true,
    needs: [],
    key: null,
    credential: null,
    config: null,
    lastRun: {
      status: "ok",
      trigger: "schedule",
      startedAt: "",
      finishedAt: "",
      message: null,
    },
    lastSuccessAt: "2026-12-15T11:00:00.000Z",
    dataThrough: "2026-12-15",
    testData: false,
    ...over,
  };
}

const metric = (
  key: string,
  value: number | null,
  previous: number | null,
) => ({
  key,
  label: key,
  value,
  previous,
});

describe("changeOf", () => {
  it("is the percent change, neutral when the previous range is partial", () => {
    expect(changeOf(52, 42)).toMatchObject({
      text: "24%",
      direction: "up",
      tone: "good",
    });
    expect(changeOf(4, 8, { lowerIsBetter: true })).toMatchObject({
      text: "50%",
      direction: "down",
      tone: "good",
    });
    expect(changeOf(278, 28, { partial: true })).toMatchObject({
      direction: "up",
      tone: "flat",
    });
    expect(changeOf(5, 0)?.text).toBe("New");
    expect(changeOf(0, 0)).toBeNull();
  });
});

describe("flowKpis", () => {
  it("adds Google and Bing clicks, gives the AI share, and says why a number is missing", () => {
    const kpis = flowKpis(
      flow(
        step({
          id: "visited",
          value: 70,
          previous: 11,
          byChannel: {
            current: { ai: 20, google: 11, bing: 0, direct: 35, other: 4 },
            previous: { ai: 0, google: 0, bing: 0, direct: 11, other: 0 },
          },
        }),
        step({
          id: "shown",
          value: 2068,
          metrics: [
            metric("google_clicks", 8, 1),
            metric("bing_clicks", 2, 0),
            metric("ai_impressions", 5, 0),
          ],
        }),
        step({
          id: "signed_up",
          value: null,
          previous: null,
          empty: {
            reason: "No account_created event yet.",
            fix: "Send account_created with the click_id from the app",
            href: "#google-analytics",
          },
        }),
      ),
    );
    const byId = Object.fromEntries(kpis.map((kpi) => [kpi.id, kpi]));
    expect(byId.visitors?.detail).toBe("29% from AI assistants");
    expect(byId.search).toMatchObject({
      value: "10",
      detail: "2,068 impressions",
    });
    expect(byId.search?.change?.text).toBe("900%");
    expect(byId.signups).toMatchObject({
      value: null,
      change: null,
      empty: { reason: "No account_created event yet." },
    });
  });
});

describe("checklist", () => {
  it("lists the owner's steps first, each store on its own, waiting last", () => {
    const items = checklist(
      flow(
        step({ id: "clicked", unit: KEY_EVENTS_UNIT, value: 52 }),
        step({
          id: "signed_up",
          empty: {
            reason: "No account_created event yet.",
            fix: "Send account_created with the click_id from the app",
            href: "#google-analytics",
          },
        }),
        step({
          id: "store",
          empty: { reason: "Both stores wait.", fix: "", href: "#sources" },
        }),
        step({
          id: "paying",
          empty: {
            reason: "No billing source connected.",
            fix: "Connect Paddle or RevenueCat",
            href: "#sources",
          },
        }),
      ),
      [
        source({
          id: "app_store",
          label: "App Store Connect",
          dataThrough: null,
          lastSuccessAt: null,
        }),
        source({
          id: "google_play",
          label: "Google Play",
          lastSuccessAt: null,
          dataThrough: null,
          lastRun: {
            status: "error",
            trigger: "schedule",
            startedAt: "",
            finishedAt: "",
            message: "The service account cannot read the reports bucket yet.",
          },
        }),
      ],
    );
    expect(items.map((item) => [item.title, item.kind])).toEqual([
      ["Send account_created with the click_id from the app", "todo"],
      ["Connect Paddle or RevenueCat", "todo"],
      ["Send click_id on site clicks", "todo"],
      ["Fix Google Play", "todo"],
      ["App Store Connect: reports pending", "waiting"],
    ]);
  });
});

describe("sourceHealth", () => {
  it("puts failing first, marks a source stale after missed runs, and says what an unconnected one adds", () => {
    const now = Date.parse("2026-12-15T12:00:00.000Z");
    const rows = sourceHealth(
      [
        source({ id: "paddle", enabled: false }),
        source({ id: "cloudflare", lastSuccessAt: "2026-12-15T05:00:00.000Z" }),
        source({
          id: "crux",
          cadence: "Daily",
          lastSuccessAt: "2026-12-14T06:00:00.000Z",
        }),
        source({
          id: "sentry",
          lastRun: {
            status: "error",
            trigger: "schedule",
            startedAt: "",
            finishedAt: "",
            message: "Sentry said 401.",
          },
        }),
      ],
      null,
      now,
    );
    expect(rows.map((row) => [row.id, row.status])).toEqual([
      ["sentry", "failing"],
      ["cloudflare", "stale"],
      ["crux", "ok"],
      ["paddle", "off"],
    ]);
    expect(rows[0]?.text).toContain("Sentry said 401.");
    expect(rows[3]?.text).toBe("What paddle adds.");
  });
});
