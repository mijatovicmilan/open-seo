import { describe, expect, it } from "vitest";
import {
  classifyReferrer,
  classifyUserAgent,
  classifyUtmSource,
} from "./trafficSources";

// Real user agents, as the operators publish them.
const UA = {
  gptbot:
    "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.1; +https://openai.com/gptbot)",
  oaiSearch:
    "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot",
  chatgptUser:
    "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot",
  claudeBot:
    "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)",
  perplexityUser:
    "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Perplexity-User/1.0; +https://perplexity.ai/perplexity-user)",
  googlebot:
    "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.69 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  googleOther:
    "Mozilla/5.0 (compatible; GoogleOther) AppleWebKit/537.36 Chrome/131.0.6778.69 Safari/537.36",
  bingbot:
    "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm) Chrome/116.0.1938.76 Safari/537.36",
  applebot:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/13.1.1 Safari/605.1.15 (Applebot/0.1; +http://www.apple.com/go/applebot)",
  metaAgent:
    "meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)",
  bytespider:
    "Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; Bytespider; spider-feedback@bytedance.com)",
  ccbot: "CCBot/2.0 (https://commoncrawl.org/faq/)",
  ahrefs: "Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)",
  unknownBot:
    "Mozilla/5.0 (compatible; SomeNewCrawler/0.3; +https://example.com/bot)",
  safari:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
};

describe("classifyUserAgent", () => {
  it("tells an operator's training, search and user-fetch agents apart", () => {
    expect(classifyUserAgent(UA.gptbot)).toEqual({
      operator: "openai",
      agent: "GPTBot",
      role: "training",
    });
    expect(classifyUserAgent(UA.oaiSearch)?.role).toBe("ai_search");
    expect(classifyUserAgent(UA.chatgptUser)?.role).toBe("user_fetch");
    expect(classifyUserAgent(UA.claudeBot)).toMatchObject({
      operator: "anthropic",
      role: "training",
    });
    expect(classifyUserAgent(UA.perplexityUser)).toMatchObject({
      operator: "perplexity",
      role: "user_fetch",
    });
  });

  it("recognises search engines and the big training crawlers", () => {
    expect(classifyUserAgent(UA.googlebot)).toMatchObject({
      operator: "google",
      agent: "Googlebot",
      role: "search_engine",
    });
    expect(classifyUserAgent(UA.googleOther)?.agent).toBe("GoogleOther");
    expect(classifyUserAgent(UA.bingbot)?.operator).toBe("microsoft");
    expect(classifyUserAgent(UA.applebot)?.operator).toBe("apple");
    expect(classifyUserAgent(UA.metaAgent)).toMatchObject({
      operator: "meta",
      role: "training",
    });
    expect(classifyUserAgent(UA.bytespider)?.operator).toBe("bytedance");
    expect(classifyUserAgent(UA.ccbot)?.operator).toBe("commoncrawl");
    expect(classifyUserAgent(UA.ahrefs)?.operator).toBe("seo_tools");
  });

  it("puts unknown bots in Other and leaves browsers alone", () => {
    expect(classifyUserAgent(UA.unknownBot)).toEqual({
      operator: "other",
      agent: "Other bot",
      role: "undeclared",
    });
    expect(classifyUserAgent(UA.safari)).toBeNull();
    expect(classifyUserAgent("")).toBeNull();
  });
});

describe("classifyReferrer", () => {
  it("finds AI assistants before search pages of the same company", () => {
    expect(classifyReferrer("https://chatgpt.com/")).toEqual({
      operator: "openai",
      kind: "ai_assistant",
    });
    expect(classifyReferrer("https://www.perplexity.ai/search/abc")).toEqual({
      operator: "perplexity",
      kind: "ai_assistant",
    });
    expect(classifyReferrer("gemini.google.com")).toEqual({
      operator: "google",
      kind: "ai_assistant",
    });
    expect(classifyReferrer("https://www.google.co.uk/")).toEqual({
      operator: "google",
      kind: "search",
    });
    expect(
      classifyReferrer("https://copilot.microsoft.com/chats/x")?.kind,
    ).toBe("ai_assistant");
    expect(classifyReferrer("https://www.bing.com/search?q=x")?.kind).toBe(
      "search",
    );
    expect(classifyReferrer("https://news.ycombinator.com/")).toBeNull();
    expect(classifyReferrer("https://notgoogle.com/")).toBeNull();
  });

  it("reads the utm_source AI assistants add to their links", () => {
    expect(classifyUtmSource("chatgpt.com")).toBe("openai");
    expect(classifyUtmSource("Perplexity")).toBe("perplexity");
    expect(classifyUtmSource("newsletter")).toBeNull();
  });
});
