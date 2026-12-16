import type { FlowChannel } from "@/types/schemas/hub-flow";
import { AI_CHANNEL, UNKNOWN_CHANNEL } from "@/types/schemas/hub-traffic";

// Seenly growth hub, charts (fork feature, see FORK-CHANGES.md): the
// visit channels as every hub screen names and colours them. The keys are
// PostHog's $channel_type values (with AI assistants split out by the
// source registry), as the Traffic sync stores them.

/** Channels with their own colour, in the order they stack; everything
 *  else is "Other". */
export const CHANNEL_COLORS: ReadonlyArray<{ channel: string; color: string }> =
  [
    { channel: AI_CHANNEL, color: "var(--o-chart-7)" },
    { channel: "Organic Search", color: "var(--o-chart-3)" },
    { channel: "Direct", color: "var(--o-chart-2)" },
    { channel: "Referral", color: "var(--o-chart-4)" },
    { channel: "Organic Social", color: "var(--o-chart-5)" },
  ];
export const OTHER_COLOR = "var(--o-chart-other)";
export const OTHER_CHANNEL = "Other";

export function channelColor(channel: string): string {
  return (
    CHANNEL_COLORS.find((entry) => entry.channel === channel)?.color ??
    OTHER_COLOR
  );
}

const LABELS: Record<string, string> = {
  [AI_CHANNEL]: "AI assistants",
  "Organic Search": "Search",
  "Organic Social": "Social",
  "Organic Video": "Video",
  "Organic Shopping": "Shopping",
  SMS: "SMS",
  [UNKNOWN_CHANNEL]: "Unknown",
};

/** "AI Assistant" → "AI assistants", "Organic Search" → "Search",
 *  "Paid Search" → "Paid search". */
export function channelLabel(channel: string): string {
  if (!channel) return LABELS[UNKNOWN_CHANNEL] ?? channel;
  return LABELS[channel] ?? channel.charAt(0) + channel.slice(1).toLowerCase();
}

/** Flow's channels (search split by engine) in the same names and
 *  colours: every search engine wears Search's colour. */
const FLOW_CHANNELS: Record<FlowChannel, { label: string; color: string }> = {
  ai: { label: channelLabel(AI_CHANNEL), color: channelColor(AI_CHANNEL) },
  google: { label: "Google search", color: channelColor("Organic Search") },
  bing: { label: "Bing search", color: channelColor("Organic Search") },
  other_search: {
    label: "Other search",
    color: channelColor("Organic Search"),
  },
  direct: { label: channelLabel("Direct"), color: channelColor("Direct") },
  referral_social: {
    label: "Referral and social",
    color: channelColor("Referral"),
  },
  other: { label: OTHER_CHANNEL, color: OTHER_COLOR },
  unknown: { label: channelLabel(UNKNOWN_CHANNEL), color: OTHER_COLOR },
};

/** A Flow channel's name and colour, or null for any other key. */
export function flowChannel(
  key: string,
): { label: string; color: string } | null {
  return Object.hasOwn(FLOW_CHANNELS, key)
    ? FLOW_CHANNELS[key as FlowChannel]
    : null;
}
