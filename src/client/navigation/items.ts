import {
  BookmarkSimpleIcon,
  TerminalWindowIcon,
  BrainIcon,
  ChartLineIcon,
  ClipboardTextIcon,
  FileTextIcon,
  GlobeIcon,
  SquaresFourIcon,
  LinkIcon,
  MapPinIcon,
  ChatCenteredIcon,
  MagnifyingGlassIcon,
  TrendUpIcon,
  // Fork addition (FORK-CHANGES.md): icons for our menu items.
  EnvelopeSimpleIcon,
  LightbulbIcon,
  SparkleIcon,
  // Fork addition (FORK-CHANGES.md): Seenly growth hub screens.
  CompassIcon,
  FunnelSimpleIcon,
  RobotIcon,
  ListChecksIcon,
  UsersThreeIcon,
  StorefrontIcon,
  CurrencyCircleDollarIcon,
  GaugeIcon,
} from "@phosphor-icons/react";
import { linkOptions } from "@tanstack/react-router";
import { GoogleGlyphMuted } from "@/client/features/gsc/GoogleGlyph";

const projectNavItems = [
  {
    to: "/p/$projectId" as const,
    label: "Dashboard",
    icon: SquaresFourIcon,
    // Without exact matching, the index path is a prefix of every project
    // route and the Dashboard item would render active everywhere.
    activeOptions: { exact: true, includeSearch: false },
  },
  {
    to: "/p/$projectId/keywords" as const,
    label: "Keyword Research",
    icon: MagnifyingGlassIcon,
  },
  {
    to: "/p/$projectId/saved" as const,
    label: "Saved Keywords",
    icon: BookmarkSimpleIcon,
  },
  {
    to: "/p/$projectId/rank-tracking" as const,
    label: "Rank Tracking",
    icon: TrendUpIcon,
  },
  {
    to: "/p/$projectId/local-seo" as const,
    label: "Local SEO",
    icon: MapPinIcon,
  },
  {
    to: "/p/$projectId/search-performance" as const,
    label: "GSC Insights",
    icon: GoogleGlyphMuted,
  },
  // Fork addition (FORK-CHANGES.md): stored Search Console history.
  {
    to: "/p/$projectId/search-insights" as const,
    label: "Search Insights",
    icon: LightbulbIcon,
  },
  {
    to: "/p/$projectId/domain" as const,
    label: "Domain Overview",
    icon: GlobeIcon,
  },
  {
    to: "/p/$projectId/backlinks" as const,
    label: "Backlinks",
    icon: LinkIcon,
  },
  // Fork addition (FORK-CHANGES.md): link outreach.
  {
    to: "/p/$projectId/outreach" as const,
    label: "Outreach",
    icon: EnvelopeSimpleIcon,
  },
  {
    to: "/p/$projectId/audit" as const,
    label: "Site Audit",
    icon: ClipboardTextIcon,
  },
  {
    to: "/p/$projectId/ai-visibility" as const,
    label: "Prompt Tracking",
    icon: ChartLineIcon,
    activeOptions: { exact: true, includeSearch: false },
  },
  {
    to: "/p/$projectId/ai-visibility/research" as const,
    label: "Prompt Research",
    icon: MagnifyingGlassIcon,
  },
  // Fork addition (FORK-CHANGES.md): Brand Lookup stays in the menu.
  {
    to: "/p/$projectId/brand-lookup" as const,
    label: "Brand Lookup",
    icon: SparkleIcon,
  },
  {
    to: "/p/$projectId/prompt-explorer" as const,
    label: "Prompt Explorer",
    icon: ChatCenteredIcon,
  },
  // Fork addition (FORK-CHANGES.md): Seenly growth hub screens.
  {
    to: "/p/$projectId/discovery" as const,
    label: "Discovery",
    icon: CompassIcon,
  },
  { to: "/p/$projectId/flow" as const, label: "Flow", icon: FunnelSimpleIcon },
  { to: "/p/$projectId/crawlers" as const, label: "Crawlers", icon: RobotIcon },
  {
    to: "/p/$projectId/indexing" as const,
    label: "Index",
    icon: ListChecksIcon,
  },
  {
    to: "/p/$projectId/traffic" as const,
    label: "Traffic",
    icon: UsersThreeIcon,
  },
  {
    to: "/p/$projectId/stores" as const,
    label: "Stores",
    icon: StorefrontIcon,
  },
  {
    to: "/p/$projectId/revenue" as const,
    label: "Revenue",
    icon: CurrencyCircleDollarIcon,
  },
  { to: "/p/$projectId/quality" as const, label: "Quality", icon: GaugeIcon },
  {
    to: "/p/$projectId/reports" as const,
    label: "Reports",
    icon: FileTextIcon,
  },
  {
    to: "/p/$projectId/context" as const,
    label: "Context",
    icon: BrainIcon,
  },
] as const;

// Project-independent. Rendered inside the project "AI Tools" group when a project
// is selected, and on its own (connectNavGroup) when none is.
// Fork addition (FORK-CHANGES.md): Agent setup lives in Settings; this item
// shows only before any project exists.
const aiNavItem = linkOptions({
  to: "/settings/agent" as const,
  label: "Agent setup",
  icon: TerminalWindowIcon,
});

// Shown only when no project is selected; with a project, Agent setup lives in
// the "AI Tools" group below.
export const connectNavGroup = {
  label: "AI Tools",
  items: [aiNavItem],
};

function getProjectNavItems(projectId: string) {
  return linkOptions(
    projectNavItems.map((item) => ({
      ...item,
      params: { projectId },
      search: {},
    })),
  );
}

// Grouped by scope: "My Site" is the project's own domain (tracked data),
// "Research" is point-at-anything lookup tools.
export function getProjectNavGroups(projectId: string) {
  const all = getProjectNavItems(projectId);
  const byPath = (path: (typeof projectNavItems)[number]["to"]) =>
    all.find((i) => i.to === path)!;

  return [
    {
      label: "Overview",
      items: [byPath("/p/$projectId")],
    },
    // Fork addition (FORK-CHANGES.md): the Seenly growth hub.
    {
      label: "Seenly",
      items: [
        byPath("/p/$projectId/discovery"),
        byPath("/p/$projectId/flow"),
        byPath("/p/$projectId/traffic"),
        byPath("/p/$projectId/crawlers"),
        byPath("/p/$projectId/indexing"),
        byPath("/p/$projectId/stores"),
        byPath("/p/$projectId/revenue"),
        byPath("/p/$projectId/quality"),
      ],
    },
    {
      label: "Research",
      items: [
        byPath("/p/$projectId/keywords"),
        byPath("/p/$projectId/domain"),
        byPath("/p/$projectId/backlinks"),
      ],
    },
    {
      label: "AI Visibility",
      items: [
        byPath("/p/$projectId/ai-visibility/research"),
        byPath("/p/$projectId/brand-lookup"),
        byPath("/p/$projectId/prompt-explorer"),
        byPath("/p/$projectId/ai-visibility"),
      ],
    },
    {
      label: "My Site",
      items: [
        // Fork addition (FORK-CHANGES.md): GSC Insights (search-performance)
        // is hidden; Search Insights replaces it and its route redirects.
        // Local SEO is hidden too and redirects to Rank Tracking.
        byPath("/p/$projectId/search-insights"),
        byPath("/p/$projectId/rank-tracking"),
        byPath("/p/$projectId/saved"),
        byPath("/p/$projectId/audit"),
        byPath("/p/$projectId/outreach"),
      ],
    },
    {
      label: "AI Tools",
      items: [byPath("/p/$projectId/reports"), byPath("/p/$projectId/context")],
    },
  ];
}

export const dataforseoHelpLinkOptions = linkOptions({
  to: "/help/dataforseo-api-key",
});
