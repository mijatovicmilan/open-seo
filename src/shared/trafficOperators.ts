// Seenly growth hub (fork feature, see FORK-CHANGES.md): the source
// registry's records, one per operator, with the user agents it crawls
// with (and why), the referrer domains its assistants send visitors from and
// the utm_source values its links carry.
//
// Seeded from lists under open licences only:
// - ai.robots.txt (https://github.com/ai-robots-txt/ai.robots.txt), MIT:
//   AI agent names, operators and purposes.
// - crawler-user-agents (https://github.com/monperrus/crawler-user-agents),
//   MIT: search engine and SEO tool user agent patterns.
// - Matomo searchengine-and-social-list, AIAssistants.yml
//   (https://github.com/matomo-org/searchengine-and-social-list), CC0:
//   AI assistant referrer domains.
// Operators' own crawler documentation settles each agent's role. The
// uptime monitors (Better Stack, Sentry) come from their vendors' docs.
//
// Robots.txt-only tokens (Google-Extended, Applebot-Extended) never appear
// in a user agent, so they are not listed.

import type { BOT_ROLES } from "./hubEnums";

export type BotRole = (typeof BOT_ROLES)[number];

type TrafficAgent = {
  /** The agent's own token, e.g. "GPTBot". Stored as the crawler name. */
  name: string;
  /** Matched against the full user agent. */
  pattern: RegExp;
  role: BotRole;
};

type TrafficOperator = {
  /** Stable id stored in the database, e.g. "openai". */
  id: string;
  label: string;
  /** Most specific first: the first match wins. */
  agents: readonly TrafficAgent[];
  /** Hosts of AI assistants that send visitors (subdomains match too). */
  aiReferrers: readonly string[];
  /** Hosts of classic search results pages. "google.*" matches any TLD. */
  searchReferrers: readonly string[];
  /** utm_source values (lowercase) its links carry. */
  utmSources: readonly string[];
};

const agent = (
  name: string,
  role: BotRole,
  pattern?: RegExp,
): TrafficAgent => ({
  name,
  role,
  pattern:
    pattern ?? new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"),
});

export const TRAFFIC_OPERATORS: readonly TrafficOperator[] = [
  {
    id: "openai",
    label: "OpenAI",
    agents: [
      agent("OAI-SearchBot", "ai_search"),
      agent("ChatGPT-User", "user_fetch"),
      agent("ChatGPT Agent", "user_fetch"),
      agent("OAI-AdsBot", "undeclared"),
      agent("GPTBot", "training"),
    ],
    aiReferrers: ["chatgpt.com", "chat.openai.com", "labs.openai.com"],
    searchReferrers: [],
    utmSources: ["chatgpt.com", "chatgpt", "openai"],
  },
  {
    id: "anthropic",
    label: "Anthropic",
    agents: [
      agent("Claude-SearchBot", "ai_search"),
      agent("Claude-User", "user_fetch"),
      agent("Claude-Web", "undeclared"),
      agent("ClaudeBot", "training"),
      agent("anthropic-ai", "training"),
    ],
    aiReferrers: ["claude.ai"],
    searchReferrers: [],
    utmSources: ["claude.ai", "claude"],
  },
  {
    id: "perplexity",
    label: "Perplexity",
    agents: [
      agent("Perplexity-User", "user_fetch"),
      agent("PerplexityBot", "ai_search"),
    ],
    aiReferrers: ["perplexity.ai"],
    searchReferrers: [],
    utmSources: ["perplexity", "perplexity.ai"],
  },
  {
    id: "google",
    label: "Google",
    agents: [
      agent("Google-InspectionTool", "search_engine"),
      agent("Storebot-Google", "search_engine"),
      agent("AdsBot-Google", "search_engine"),
      agent("Mediapartners-Google", "search_engine"),
      agent("Googlebot", "search_engine"),
      agent("Google-CloudVertexBot", "user_fetch"),
      agent("Gemini-Deep-Research", "user_fetch"),
      agent("Google-NotebookLM", "user_fetch"),
      agent("GoogleAgent-URLContext", "user_fetch"),
      agent("GoogleAgent-Mariner", "user_fetch"),
      agent("Google-Agent", "user_fetch"),
      agent("GoogleOther", "undeclared"),
    ],
    aiReferrers: [
      "gemini.google.com",
      "bard.google.com",
      "notebooklm.google.com",
    ],
    searchReferrers: ["google.*"],
    utmSources: ["gemini", "gemini.google.com"],
  },
  {
    id: "microsoft",
    label: "Microsoft (Bing, Copilot)",
    agents: [
      agent("BingPreview", "search_engine"),
      agent("AdIdxBot", "search_engine"),
      agent("bingbot", "search_engine"),
      agent("msnbot", "search_engine"),
      agent("AzureAI-SearchBot", "ai_search"),
    ],
    aiReferrers: ["copilot.microsoft.com", "copilot.cloud.microsoft"],
    searchReferrers: ["bing.com"],
    utmSources: ["copilot", "copilot.com", "copilot.microsoft.com"],
  },
  {
    id: "apple",
    label: "Apple",
    agents: [agent("Applebot", "search_engine")],
    aiReferrers: [],
    searchReferrers: [],
    utmSources: [],
  },
  {
    id: "meta",
    label: "Meta",
    agents: [
      agent("meta-externalfetcher", "user_fetch"),
      // Link previews for Meta AI's agent (agent.meta.ai).
      agent("HatchFeed", "user_fetch"),
      agent("meta-webindexer", "ai_search"),
      agent("meta-externalagent", "training"),
      agent("FacebookBot", "training"),
      agent("facebookexternalhit", "undeclared"),
    ],
    aiReferrers: ["meta.ai"],
    searchReferrers: [],
    utmSources: ["meta.ai"],
  },
  {
    id: "bytedance",
    label: "ByteDance",
    agents: [
      agent("DoubaoBot", "ai_search"),
      agent("Bytespider", "training"),
      agent("TikTokSpider", "training"),
    ],
    aiReferrers: ["doubao.com"],
    searchReferrers: [],
    utmSources: [],
  },
  {
    id: "commoncrawl",
    label: "Common Crawl",
    agents: [agent("CCBot", "training")],
    aiReferrers: [],
    searchReferrers: [],
    utmSources: [],
  },
  {
    id: "duckduckgo",
    label: "DuckDuckGo",
    agents: [
      agent("DuckAssistBot", "ai_search"),
      agent("DuckDuckBot", "search_engine"),
    ],
    aiReferrers: ["duck.ai"],
    searchReferrers: ["duckduckgo.com"],
    utmSources: ["duck.ai"],
  },
  {
    id: "yandex",
    label: "Yandex",
    agents: [
      agent("YandexAdditional", "training"),
      agent("YandexBot", "search_engine"),
    ],
    aiReferrers: [],
    searchReferrers: ["yandex.*", "ya.ru"],
    utmSources: [],
  },
  {
    id: "you",
    label: "You.com",
    agents: [agent("YouBot", "ai_search")],
    aiReferrers: ["you.com"],
    searchReferrers: [],
    utmSources: ["you.com"],
  },
  {
    id: "mistral",
    label: "Mistral",
    agents: [
      agent("MistralAI-User", "user_fetch"),
      agent("MistralAI-Index", "ai_search"),
      agent("MistralAI-Training", "training"),
    ],
    aiReferrers: ["chat.mistral.ai"],
    searchReferrers: [],
    utmSources: ["mistral", "chat.mistral.ai"],
  },
  {
    id: "xai",
    label: "xAI (Grok)",
    agents: [agent("GrokBot", "ai_search"), agent("xAI-Grok", "training")],
    aiReferrers: ["grok.com"],
    searchReferrers: [],
    utmSources: ["grok", "grok.com"],
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    agents: [agent("DeepSeekBot", "training")],
    aiReferrers: ["chat.deepseek.com"],
    searchReferrers: [],
    utmSources: ["deepseek"],
  },
  {
    id: "amazon",
    label: "Amazon",
    agents: [
      agent("Amzn-SearchBot", "ai_search"),
      agent("Amzn-User", "user_fetch"),
      agent("Amazonbot", "training"),
    ],
    aiReferrers: [],
    searchReferrers: [],
    utmSources: [],
  },
  {
    id: "cohere",
    label: "Cohere",
    agents: [
      agent("cohere-training-data-crawler", "training"),
      agent("cohere-ai", "user_fetch"),
    ],
    aiReferrers: [],
    searchReferrers: [],
    utmSources: [],
  },
  {
    id: "baidu",
    label: "Baidu",
    agents: [
      agent("ERNIEBot", "training"),
      agent("Baiduspider", "search_engine"),
    ],
    aiReferrers: ["yiyan.baidu.com", "ai.baidu.com"],
    searchReferrers: ["baidu.com"],
    utmSources: [],
  },
  {
    id: "moonshot",
    label: "Moonshot (Kimi)",
    agents: [
      agent("Kimi-SearchBot", "ai_search"),
      agent("Kimi-User", "user_fetch"),
      agent("MoonshotBot", "training"),
      agent("KimiBot", "training"),
    ],
    aiReferrers: ["kimi.com", "kimi.moonshot.cn"],
    searchReferrers: [],
    utmSources: ["kimi"],
  },
  {
    id: "alibaba",
    label: "Alibaba (Qwen)",
    agents: [agent("TongyiBot", "user_fetch"), agent("QwenBot", "training")],
    aiReferrers: ["chat.qwen.ai"],
    searchReferrers: [],
    utmSources: ["qwen"],
  },
  {
    id: "huawei",
    label: "Huawei",
    agents: [agent("PetalBot", "search_engine"), agent("PanguBot", "training")],
    aiReferrers: [],
    searchReferrers: [],
    utmSources: [],
  },
  {
    id: "brave",
    label: "Brave",
    agents: [agent("Bravebot", "search_engine")],
    aiReferrers: [],
    searchReferrers: ["search.brave.com"],
    utmSources: [],
  },
  {
    id: "keenable",
    label: "Keenable",
    agents: [agent("KeenableBot", "ai_search")],
    aiReferrers: [],
    searchReferrers: [],
    utmSources: [],
  },
  {
    id: "parallel",
    label: "Parallel",
    agents: [agent("Shap-User", "user_fetch"), agent("ShapBot", "ai_search")],
    aiReferrers: [],
    searchReferrers: [],
    utmSources: [],
  },
  {
    // Uptime checks, not crawlers: kept apart so they don't count as
    // unknown bots.
    id: "monitoring",
    label: "Uptime monitors",
    agents: [
      agent("Better Stack", "undeclared", /Better (?:Stack|Uptime)/i),
      agent("SentryUptimeBot", "undeclared"),
    ],
    aiReferrers: [],
    searchReferrers: [],
    utmSources: [],
  },
  {
    id: "seo_tools",
    label: "SEO tools",
    agents: [
      agent("AhrefsBot", "undeclared"),
      agent("AhrefsSiteAudit", "undeclared"),
      agent("SemrushBot", "undeclared"),
      agent("MJ12bot", "undeclared"),
      agent("DotBot", "undeclared"),
      agent("DataForSeoBot", "undeclared"),
      agent("Screaming Frog SEO Spider", "undeclared"),
      agent("OpenSEO-Audit", "undeclared"),
    ],
    aiReferrers: [],
    searchReferrers: [],
    utmSources: [],
  },
];
