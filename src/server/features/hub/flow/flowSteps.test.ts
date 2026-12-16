import { describe, expect, it } from "vitest";
import {
  clickBasis,
  emptyChannels,
  type FlowInput,
  type FlowPeriod,
  type FlowSourceState,
} from "./flowModel";
import { clicked, paying, signedUp, store, visited } from "./flowPeopleSteps";
import { found, shown } from "./flowSearchSteps";

const synced = (id: string, over: Partial<FlowSourceState> = {}) => ({
  id,
  label: id,
  enabled: true,
  href: `#source-${id}`,
  needs: [],
  lastSuccessAt: "2026-12-15T10:00:00.000Z",
  dataThrough: "2026-12-15",
  lastRun: { status: "ok", message: null },
  ...over,
});

function period(over: Partial<FlowPeriod> = {}): FlowPeriod {
  return {
    crawl: {
      pages: 0,
      searchPages: 0,
      aiPages: 0,
      requests: {
        search_engine: 0,
        ai_search: 0,
        user_fetch: 0,
        training: 0,
        probably_ai: 0,
        other: 0,
      },
    },
    search: {
      googleImpressions: 0,
      googleClicks: 0,
      bingImpressions: 0,
      bingClicks: 0,
      aiImpressions: 0,
    },
    visits: emptyChannels(),
    clicks: emptyChannels(),
    signups: emptyChannels(),
    stores: [],
    revenue: {
      newTrials: 0,
      newSubscriptions: 0,
      activeSubscriptions: null,
      revenue: [],
    },
    ...over,
  };
}

function input(over: Partial<FlowInput> = {}): FlowInput {
  return {
    scope: "site",
    sources: {
      cloudflare: synced("cloudflare"),
      sitemap: synced("sitemap"),
      url_inspection: synced("url_inspection"),
      search_console: synced("search_console"),
      bing: synced("bing"),
      bing_index: synced("bing_index"),
      gsc_ai: synced("gsc_ai"),
      posthog: synced("posthog"),
      app_store: synced("app_store"),
      google_play: synced("google_play"),
      paddle: synced("paddle"),
      revenuecat: synced("revenuecat"),
    },
    current: period(),
    previous: period(),
    index: {
      sitemapPages: 0,
      googleIndexed: 0,
      bingIndexed: 0,
      notInspected: 0,
      indexedShown: 0,
      googleReason: null,
    },
    clicks: { kind: "click_id" },
    signupsEver: 1,
    sandboxed: [],
    ...over,
  };
}

const channels = (over: Partial<ReturnType<typeof emptyChannels>>) => ({
  ...emptyChannels(),
  ...over,
});

describe("flow steps", () => {
  it("passes on the share of each step, null where there is no whole", () => {
    const flow = input({
      current: period({
        search: {
          googleImpressions: 900,
          googleClicks: 30,
          bingImpressions: 100,
          bingClicks: 0,
          aiImpressions: 0,
        },
        visits: channels({
          google: 30,
          bing: 10,
          other_search: 10,
          direct: 50,
        }),
        clicks: channels({ google: 4, direct: 6 }),
        signups: channels({ google: 1, unknown: 1 }),
        stores: [{ id: "app_store", pageViews: 200, downloads: 50 }],
      }),
    });

    expect(shown(flow).toNext?.share).toBe(0.05);
    expect(visited(flow).toNext?.share).toBe(0.1);
    expect(clicked(flow).toNext?.share).toBe(0.2);
    expect(store(flow).toNext?.share).toBe(0.25);
    // Nothing in the range before: no share, not 0%.
    expect(visited(flow).toNext?.previous).toBeNull();
    expect(visited(flow).byChannel?.current).toEqual({
      ai: 0,
      google: 30,
      bing: 10,
      direct: 50,
      other: 10,
    });
    expect(
      signedUp(flow).metrics.find((m) => m.key === "unknown_share")?.value,
    ).toBe(0.5);
  });

  it("falls back to the PostHog key events only while no click carried click_id", () => {
    const posthog = synced("posthog");
    expect(
      clickBasis({ posthog, clicksEver: 3, keyEvents: ["signup_clicked"] }),
    ).toEqual({ kind: "click_id" });
    expect(
      clickBasis({ posthog, clicksEver: 0, keyEvents: ["signup_clicked"] }),
    ).toEqual({ kind: "key_events", events: ["signup_clicked"] });
    expect(clickBasis({ posthog, clicksEver: 0, keyEvents: [] })).toMatchObject(
      {
        kind: "none",
        empty: { href: "#attribution" },
      },
    );

    const step = clicked(
      input({ clicks: { kind: "key_events", events: ["signup_clicked"] } }),
    );
    expect(step.unit).toBe("key events, standing in for clicks");
    expect(step.notes[0]).toContain("PostHog key events (signup_clicked)");
  });

  it("says why a step is empty and how to fix it, with no numbers", () => {
    const sources = input().sources;
    const step = found(
      input({
        sources: {
          ...sources,
          cloudflare: synced("cloudflare", {
            enabled: false,
            label: "Cloudflare",
          }),
        },
      }),
    );
    expect(step.empty).toMatchObject({ fix: "Connect Cloudflare" });
    expect(step.value).toBeNull();

    expect(
      paying(
        input({
          sources: {
            ...sources,
            paddle: synced("paddle", { enabled: false }),
            revenuecat: synced("revenuecat", { enabled: false }),
          },
        }),
      ).empty?.reason,
    ).toBe("No billing source connected.");

    const stores = store(
      input({
        sources: {
          ...sources,
          app_store: synced("app_store", {
            label: "App Store",
            dataThrough: null,
            lastRun: {
              status: "ok",
              message: "Waiting for Apple's first daily reports.",
            },
          }),
          google_play: synced("google_play", {
            label: "Google Play",
            lastSuccessAt: null,
            lastRun: {
              status: "error",
              message: "Grant the service account access.",
            },
          }),
        },
      }),
    );
    expect(stores.empty?.reason).toBe(
      "App Store: no reports yet. Google Play: last run failed.",
    );
    expect(stores.notes).toContain(
      "Google Play: Grant the service account access.",
    );
    // The fix is the one the owner can act on, on its own row.
    expect(stores.empty?.href).toBe("#source-google_play");
    expect(stores.empty?.fix).toContain("Google Play");
  });

  it("marks Paddle sandbox numbers as test data", () => {
    const step = paying(
      input({
        sandboxed: ["Paddle"],
        current: period({
          revenue: {
            newTrials: 2,
            newSubscriptions: 3,
            activeSubscriptions: 8,
            revenue: [{ currency: "USD", amount: 4500 }],
          },
        }),
      }),
    );
    expect(step.value).toBe(3);
    expect(step.testData).toBe(true);
    expect(step.notes).toContain("Paddle reads its sandbox: test data.");
  });
});
