import { describe, expect, it } from "vitest";
import { classifyVisit, foldTrafficRows } from "./trafficRows";

const visit = (overrides: Partial<Parameters<typeof classifyVisit>[0]>) =>
  classifyVisit({
    channel: null,
    referringDomain: "$direct",
    utmSource: null,
    ...overrides,
  });

describe("classifyVisit", () => {
  it("credits an AI assistant by referrer, then by utm_source, over PostHog's channel", () => {
    expect(
      visit({ channel: "Referral", referringDomain: "chatgpt.com" }),
    ).toEqual({
      channel: "AI Assistant",
      source: "openai",
    });
    // ChatGPT links carry utm_source=chatgpt.com with no referrer: PostHog says Direct.
    expect(visit({ channel: "Direct", utmSource: "chatgpt.com" })).toEqual({
      channel: "AI Assistant",
      source: "openai",
    });
  });

  it("keeps PostHog's AI channel for an assistant the registry does not know", () => {
    expect(visit({ channel: "AI" })).toEqual({
      channel: "AI Assistant",
      source: "",
    });
  });

  it("keeps other channels, with the search engine as source", () => {
    expect(
      visit({ channel: "Organic Search", referringDomain: "www.google.co.uk" }),
    ).toEqual({
      channel: "Organic Search",
      source: "google",
    });
    expect(visit({ channel: null })).toEqual({
      channel: "Unknown",
      source: "",
    });
  });
});

describe("foldTrafficRows", () => {
  const row = {
    date: "2026-12-14",
    host: "tinythen.com",
    channel: "Direct",
    referringDomain: "$direct",
    utmSource: null,
    sessions: 1,
    visitors: 1,
  };

  it("joins the same page under one normalized path and leaves other hosts out", () => {
    const rows = foldTrafficRows(
      [
        { ...row, landing: "/guides/x/" },
        {
          ...row,
          landing: "/guides/x",
          host: "www.tinythen.com",
          sessions: 2,
          visitors: 2,
        },
        { ...row, landing: "/guides/x", host: "app.tinythen.com" },
      ],
      "tinythen.com",
    );
    expect(rows).toEqual([
      {
        date: "2026-12-14",
        path: "/guides/x",
        channel: "Direct",
        source: "",
        sessions: 3,
        visitors: 3,
      },
    ]);
  });
});
