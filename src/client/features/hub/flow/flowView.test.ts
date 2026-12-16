import { describe, expect, it } from "vitest";
import { FLOW_STEPS, type FlowGroup } from "@/types/schemas/hub-flow";
import type { FlowStep } from "./flowQueries";
import { biggestDropOff, changeOf, viewSteps } from "./flowView";
import { conversionInto } from "./stageModel";

const groups = (over: Partial<Record<FlowGroup, number>>) => ({
  ai: 0,
  google: 0,
  bing: 0,
  direct: 0,
  other: 0,
  ...over,
});

function step(over: Partial<FlowStep> & Pick<FlowStep, "id">): FlowStep {
  return {
    label: over.id,
    unit: "things",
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

const steps: FlowStep[] = [
  step({
    id: "shown",
    value: 1_000,
    metrics: [
      {
        key: "google_impressions",
        label: "Google impressions",
        value: 800,
        previous: 400,
      },
    ],
    toNext: { share: 0.02, previous: null, label: "of impressions" },
  }),
  step({
    id: "visited",
    value: 100,
    previous: 50,
    byChannel: {
      current: groups({ google: 40, direct: 60 }),
      previous: groups({ google: 10, direct: 40 }),
    },
    toNext: { share: 0.3, previous: 0.2, label: "of visits clicked" },
  }),
  step({
    id: "clicked",
    value: 30,
    previous: 10,
    byChannel: {
      current: groups({ google: 10, direct: 20 }),
      previous: groups({ google: 5, direct: 5 }),
    },
    // No signups yet: the flow has no share to the next step.
    toNext: { share: null, previous: null, label: "of clicks signed up" },
  }),
  step({
    id: "signed_up",
    empty: {
      reason: "No account_created event yet.",
      fix: "Send it",
      href: null,
    },
  }),
  step({
    id: "found",
    value: 52,
    toNext: { share: 0.01, previous: null, label: "x" },
  }),
];

describe("viewSteps", () => {
  it("recomputes the numbers and the shares moving on for one channel", () => {
    const [shown, visited, clicked, , found] = viewSteps(steps, "google");
    expect(shown).toMatchObject({ value: 800, previous: 400, split: true });
    expect(shown?.toNext).toMatchObject({
      share: 40 / 800,
      previous: 10 / 400,
    });
    expect(visited).toMatchObject({ value: 40, previous: 10 });
    expect(visited?.toNext).toMatchObject({ share: 10 / 40, previous: 5 / 10 });
    // A share the whole flow has none for stays empty.
    expect(clicked?.toNext).toMatchObject({ share: null, previous: null });
    expect(found).toMatchObject({ value: 52, split: false });
  });

  it("leaves search impressions whole for a channel that is no engine", () => {
    const [shown] = viewSteps(steps, "direct");
    expect(shown).toMatchObject({ value: 1_000, split: false });
  });
});

describe("biggestDropOff", () => {
  it("is the smallest share among the steps split for the channel", () => {
    expect(biggestDropOff(viewSteps(steps, "all"))?.id).toBe("found");
    expect(biggestDropOff(viewSteps(steps, "google"))?.id).toBe("shown");
  });
});

describe("changeOf", () => {
  it("is a plain difference under 20, a whole percentage above, and toneless on a partial range", () => {
    expect(changeOf(52, 42)).toMatchObject({
      text: "24%",
      direction: "up",
      tone: "good",
    });
    expect(changeOf(51, 50)).toMatchObject({ text: "2%" });
    expect(changeOf(1001, 1000)).toMatchObject({ text: "<1%" });
    expect(changeOf(5, 0)).toMatchObject({ text: "+5", tone: "good" });
    expect(changeOf(4, 8, { lowerIsBetter: true })).toMatchObject({
      text: "−4",
      direction: "down",
      tone: "good",
    });
    expect(changeOf(278, 28, { partial: true })).toMatchObject({
      direction: "up",
      tone: "flat",
    });
  });
});

const share = (value: number, label: string) => ({
  share: value,
  previous: null,
  label,
});

describe("conversionInto", () => {
  it("takes Paying's share from Signed up, Store's from its own page views, and none next to an empty stage", () => {
    const all = viewSteps(
      FLOW_STEPS.map((id) =>
        step({
          id,
          toNext:
            id === "signed_up"
              ? share(0.2, "of signups started paying")
              : id === "store"
                ? share(0.5, "of page views became a download")
                : share(0.9, `${id} moves on`),
          empty:
            id === "indexed"
              ? { reason: "Not connected.", fix: "Connect", href: "#x" }
              : null,
        }),
      ),
      "all",
    );
    const into = (id: string) =>
      conversionInto(
        all,
        all.findIndex((entry) => entry.id === id),
      );
    expect(into("paying")).toMatchObject({ share: 0.2, from: "signed_up" });
    expect(into("store")).toMatchObject({ share: 0.5, from: "store" });
    expect(into("shown")).toBeNull();
    expect(into("visited")).toMatchObject({ share: 0.9, ratio: true });
  });
});
