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
