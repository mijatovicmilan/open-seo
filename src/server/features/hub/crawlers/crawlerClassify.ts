import {
  classifyUserAgent,
  OTHER_OPERATOR_ID,
  type BotRole,
} from "@/shared/trafficSources";
import { HTTP_STATUS_CLASSES } from "@/shared/hubEnums";

// Seenly growth hub, Crawlers (fork feature, see FORK-CHANGES.md): which
// crawler a Cloudflare request group came from. Named agents come from the
// shared registry. Bots the registry doesn't know stay "Other bot", unless
// they look like AI (Cloudflare files them under an AI category, or the user
// agent carries an AI hint): those keep their own name under the
// "probably_ai" operator, so the screen can show them apart and flagged.
// Browsers are not crawlers and are dropped.

/** Operator id for undeclared bots that look like AI. Not a registry
 *  operator: nothing confirms who runs them. */
export const PROBABLY_AI_OPERATOR = "probably_ai";

export type HttpStatusClass = (typeof HTTP_STATUS_CLASSES)[number];

export type CrawlerMatch = {
  bot: string;
  operator: string;
  role: BotRole;
  verified: boolean;
};

// Cloudflare's verifiedBotCategory values for AI bots: "AI Crawler",
// "AI Assistant", "AI Search".
const AI_CATEGORY = /\bAI\b/;
// An AI hint in a user agent no registry entry claims: an .ai domain, or a
// product token naming AI, an LLM or a model family.
const AI_HINT =
  /\.ai\b|\bai[-_ ]?(?:bot|agent|crawler|search|assistant|fetch)|(?:bot|agent|crawler)[-_ ]?ai\b|gpt|\bllm|openai|anthropic|claude|gemini|copilot|perplexity|deepseek|mistral|qwen/i;

// The bot's own token: "compatible; KeenableBot/1.0", a token ending in
// bot/crawler/spider/agent, or the leading product of a non-browser UA.
const COMPATIBLE_TOKEN = /compatible;\s*([A-Za-z][\w.-]{1,40})/i;
const BOT_TOKEN =
  /([A-Za-z][\w.-]{0,40}(?:bot|crawler|spider|fetcher|agent))\b/i;
const LEADING_TOKEN = /^([A-Za-z][\w.-]{1,40})\//;
const MAX_BOT_NAME = 60;
const BOT_INFO_LINK = /\+https?:\/\//i;

function botToken(userAgent: string): string | null {
  for (const pattern of [COMPATIBLE_TOKEN, BOT_TOKEN, LEADING_TOKEN]) {
    const name = pattern.exec(userAgent)?.[1];
    if (name && !/^mozilla$/i.test(name)) return name.slice(0, MAX_BOT_NAME);
  }
  return null;
}

/** The crawler behind a user agent and Cloudflare's verified-bot category
 *  ("" when Cloudflare named none); null for a browser. */
export function classifyCrawler(
  userAgent: string,
  verifiedBotCategory: string,
): CrawlerMatch | null {
  const verified = verifiedBotCategory.trim() !== "";
  const match = classifyUserAgent(userAgent);
  if (match && match.operator !== OTHER_OPERATOR_ID) {
    return {
      bot: match.agent,
      operator: match.operator,
      role: match.role,
      verified,
    };
  }
  // Anything Cloudflare verified counts, whatever its UA says, and so does a
  // UA with a bot's "+https://…" info link ("HatchFeed/1.0 (+https://…)").
  if (!match && !verified && !BOT_INFO_LINK.test(userAgent)) return null;
  if (AI_CATEGORY.test(verifiedBotCategory) || AI_HINT.test(userAgent)) {
    return {
      bot: botToken(userAgent) ?? "Unnamed AI bot",
      operator: PROBABLY_AI_OPERATOR,
      role: "undeclared",
      verified,
    };
  }
  return {
    bot: "Other bot",
    operator: OTHER_OPERATOR_ID,
    role: "undeclared",
    verified,
  };
}

/** "4xx" for 404; null for a status Cloudflare logs without a response
 *  (0) or anything outside 100–599. */
export function statusClass(status: number): HttpStatusClass | null {
  const index = Math.floor(status / 100) - 1;
  return HTTP_STATUS_CLASSES[index] ?? null;
}
