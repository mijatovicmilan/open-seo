import { describe, expect, it } from "vitest";
import { classifyCrawler, statusClass } from "./crawlerClassify";

describe("classifyCrawler", () => {
  it("names registry agents with their operator and role", () => {
    expect(
      classifyCrawler(
        "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot",
        "AI Assistant",
      ),
    ).toEqual({
      bot: "ChatGPT-User",
      operator: "openai",
      role: "user_fetch",
      verified: true,
    });
  });

  it("drops browsers unless Cloudflare verified them as a bot", () => {
    const chrome =
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36";
    expect(classifyCrawler(chrome, "")).toBeNull();
    expect(classifyCrawler(chrome, "Page Preview")).toMatchObject({
      bot: "Other bot",
      operator: "other",
      verified: true,
    });
  });

  it("flags unknown bots that look like AI under their own name", () => {
    // Cloudflare's AI category, with no AI hint in the user agent.
    expect(
      classifyCrawler(
        "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ShapBot/0.1.0",
        "AI Search",
      ),
    ).toEqual({
      bot: "ShapBot",
      operator: "probably_ai",
      role: "undeclared",
      verified: true,
    });
    // An .ai domain in an unverified bot's user agent.
    expect(
      classifyCrawler(
        "HatchFeed/1.0 (+https://agent.meta.ai; link preview)",
        "",
      ),
    ).toMatchObject({ bot: "HatchFeed", operator: "probably_ai" });
    // An unknown bot with no AI sign stays "Other bot".
    expect(
      classifyCrawler("SentryUptimeBot/1.0 (+http://docs.sentry.io/)", ""),
    ).toMatchObject({ bot: "Other bot", operator: "other" });
  });
});

describe("statusClass", () => {
  it("maps statuses to classes and rejects what isn't one", () => {
    expect(statusClass(404)).toBe("4xx");
    expect(statusClass(503)).toBe("5xx");
    expect(statusClass(0)).toBeNull();
    expect(statusClass(600)).toBeNull();
  });
});
