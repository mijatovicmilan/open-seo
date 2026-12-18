import { describe, expect, it } from "vitest";
import { FLOW_STEPS } from "@/types/schemas/hub-flow";
import type { Flow, FlowStep } from "../flow/flowQueries";
import type { HubSource } from "../hubQueries";
import { checklist, sourceHealth } from "./overviewHealth";
import { overviewTiles } from "./overviewModel";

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

function flow(...steps: FlowStep[]): Flow {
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

describe("overviewTiles", () => {
  it("adds Google and Bing clicks, and turns a missing number into its fix", () => {
    const tiles = overviewTiles(
      flow(
        step({
          id: "shown",
          value: 2068,
          metrics: [metric("google_clicks", 8, 1), metric("bing_clicks", 2, 0)],
        }),
        step({
          id: "signed_up",
          value: null,
          previous: null,
          empty: {
            reason: "No account_created event yet.",
            fix: "Send account_created",
            href: "#attribution",
          },
        }),
      ),
      null,
      (href) => `/settings${href}`,
    );
    const byId = Object.fromEntries(tiles.map((tile) => [tile.id, tile]));
    expect(byId.search).toMatchObject({
      value: 10,
      delta: { current: 10, previous: 1 },
      compareText: "2,068 impr.",
    });
    expect(byId.signups).toMatchObject({
      value: null,
      state: "notConnected",
      cta: { label: "Send account_created", href: "/settings#attribution" },
    });
  });
});

describe("checklist", () => {
  it("lists the owner's steps first, each store on its own, waiting last", () => {
    const items = checklist(
      flow(
        step({ id: "clicked", fallback: true, value: 52 }),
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
      ["Fix Google Play", "todo"],
      ["No website clicks with a tracking ID yet", "waiting"],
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
