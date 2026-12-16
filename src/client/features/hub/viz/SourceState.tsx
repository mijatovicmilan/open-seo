// Seenly growth hub, charts (fork feature, see FORK-CHANGES.md): the one
// look for a panel or section whose source cannot show numbers yet. It
// takes the place of the missing content: an icon, a short title, one
// sentence on what happens next, one action (Optic's SectionMessage).
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowsClockwiseIcon,
  ChartLineIcon,
  ClockCountdownIcon,
  FlaskIcon,
  PlugsIcon,
} from "@phosphor-icons/react";
import { Btn, btnClass, SectionMessage } from "@/client/components/optic";

export type SourceStateKind =
  | "notConnected"
  | "syncing"
  | "tooLittleData"
  | "sandbox"
  | "stale";

const LOOK = {
  notConnected: { icon: PlugsIcon, tone: "neutral" },
  syncing: { icon: ArrowsClockwiseIcon, tone: "neutral" },
  tooLittleData: { icon: ChartLineIcon, tone: "neutral" },
  sandbox: { icon: FlaskIcon, tone: "warn" },
  stale: { icon: ClockCountdownIcon, tone: "warn" },
} as const;

/** The default titles, when the screen has nothing more exact. */
const TITLE: Record<SourceStateKind, (source: string) => string> = {
  notConnected: (source) => `Connect ${source}`,
  syncing: (source) => `${source} is syncing`,
  tooLittleData: () => "Too little data yet",
  sandbox: () => "Test data",
  stale: (source) => `${source} has not updated`,
};

/**
 * - `kind`: notConnected (with a Connect link), syncing (first sync
 *   running), tooLittleData (under the threshold a number means
 *   something), sandbox (test data, not revenue), stale (the last
 *   successful run is old).
 * - `source`: the source's name ("PostHog").
 * - `title`: overrides the default title.
 * - `children`: one sentence: what it unlocks, how long it takes.
 * - `action`: the one button, as a link (`href`) or a click (`onClick`).
 *   notConnected's is primary, every other kind's secondary.
 * - `compact`: for a card or tile-sized place.
 */
export function SourceState({
  kind,
  source,
  title,
  children,
  action,
  compact = false,
}: {
  kind: SourceStateKind;
  source: string;
  title?: string;
  children?: ReactNode;
  action?: {
    label: string;
    href?: string;
    onClick?: () => void;
    pending?: boolean;
  };
  compact?: boolean;
}) {
  const look = LOOK[kind];
  const variant = kind === "notConnected" ? "primary" : "secondary";
  return (
    <SectionMessage
      icon={look.icon}
      tone={look.tone}
      compact={compact}
      title={title ?? TITLE[kind](source)}
      actions={
        action ? (
          action.href ? (
            <Link to={action.href} className={btnClass(variant, "sm")}>
              {action.label}
            </Link>
          ) : (
            <Btn
              variant={variant}
              size="sm"
              pending={action.pending}
              onClick={action.onClick}
            >
              {action.label}
            </Btn>
          )
        ) : undefined
      }
    >
      {children}
    </SectionMessage>
  );
}
