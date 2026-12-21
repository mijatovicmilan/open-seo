import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { CursorClickIcon } from "@phosphor-icons/react";
import {
  btnClass,
  cssVars,
  fmtInt,
  Panel,
  SectionMessage,
} from "@/client/components/optic";
import { InfoTip } from "@/client/features/dashboard/parts";
import { UNKNOWN_CHANNEL } from "@/types/schemas/hub-traffic";
import { needHref } from "../hubQueries";
import { BreakdownCard, type BreakdownTab } from "../viz/BreakdownCard";
import { fmtShare } from "../viz/format";
import { RankList, type RankRow } from "../viz/RankList";
import type { TrafficFilters } from "./TrafficBoard";
import { Scope, scopeNote } from "./TrafficBreakdowns";
import { channelColor, channelLabel } from "../viz/channels";
import type { FlowPeople, TrafficOverview } from "./trafficQueries";

// Seenly growth hub, Traffic (fork feature, see FORK-CHANGES.md): signups
// credited to the CTA click that led to them, by the visit's entry channel
// or by page (the landing page: first-page credit; the page clicked on:
// last-page credit), and CTA clicks per placement. Signups no click
// explains are listed as Unknown; why sits behind (i).

type Signups = TrafficOverview["signups"];
type Row = { key: string | null; clicks: number; signups: number };

const CREDIT_INFO =
  "Each account_created is credited to the CTA click with the same click_id when the click came at most 7 days before. Landing page is first-page credit, clicked page last-page credit.";

function unknownText(signups: Signups): string {
  const unknown = signups.noClickId + signups.unmatched;
  if (unknown === 0)
    return "Every signup in this period is credited to a click.";
  const parts = [
    signups.noClickId > 0
      ? `${fmtInt(signups.noClickId)} came without a click_id (not from a CTA on the site)`
      : null,
    signups.unmatched > 0
      ? `${fmtInt(signups.unmatched)} had no CTA click in the 7 days before`
      : null,
  ].filter(Boolean);
  return `${fmtInt(unknown)} of ${fmtInt(signups.signups)} signups (${fmtShare(unknown, signups.signups)}) are Unknown: ${parts.join("; ")}.`;
}

function toRows(rows: Row[], channels: boolean): RankRow[] {
  return rows.map((row) => {
    const key = row.key ?? UNKNOWN_CHANNEL;
    return {
      key: row.key ?? "\u0000unknown",
      label: channels ? channelLabel(key) : key,
      icon: channels ? (
        <span
          className="o-hub-traffic-dot"
          style={cssVars({ "--c": channelColor(key) })}
        />
      ) : undefined,
      value: row.signups,
      sub: row.clicks > 0 ? `${fmtInt(row.clicks)} clicks` : undefined,
    };
  });
}

/** The same footnote under every tab. */
function withFoot(foot: ReactNode, tabs: BreakdownTab[]): BreakdownTab[] {
  return tabs.map((tab) => ({
    ...tab,
    content: (
      <>
        {tab.content}
        {foot}
      </>
    ),
  }));
}

/** Why there are no signups to credit, as Flow and the dashboard say it,
 *  with where to set it up. */
function NoSignups({
  projectId,
  people,
}: {
  projectId: string;
  people: FlowPeople | null | undefined;
}) {
  const empty = people?.signedUp.empty ?? null;
  const clicked = people?.clicked;
  return (
    <Panel>
      <SectionMessage
        icon={CursorClickIcon}
        title="No signups to credit yet"
        actions={
          empty?.href ? (
            <Link
              to={needHref(projectId, empty.href)}
              className={btnClass("secondary", "sm")}
            >
              {empty.fix}
            </Link>
          ) : undefined
        }
      >
        {empty?.reason ?? "No CTA clicks or signups in this period."}{" "}
        {clicked?.fallback && clicked.value !== null
          ? `${fmtInt(clicked.value)} key events stand in for clicks meanwhile.`
          : null}{" "}
        <InfoTip label="How signups are credited">
          Signups are credited through a click_id: the site sends it with each
          sign-up click (any site event with a click_id property, with its
          placement), and the app sends account_created with the same one.
        </InfoTip>
      </SectionMessage>
    </Panel>
  );
}

export function SignupsPanel({
  projectId,
  overview,
  people,
  filters,
}: {
  projectId: string;
  overview: TrafficOverview | undefined;
  people: FlowPeople | null | undefined;
  filters: TrafficFilters;
}) {
  const scope = scopeNote(filters);
  const signups = overview?.signups;
  // Under a channel filter, none of that channel is no reason to set up.
  if (
    people?.signedUp.empty ||
    (!filters.channel &&
      signups &&
      signups.signups === 0 &&
      signups.clicks === 0)
  ) {
    return <NoSignups projectId={projectId} people={people} />;
  }
  const loading = !signups;
  const placements: RankRow[] = (overview?.placements ?? []).map((row) => ({
    key: row.placement,
    label: row.placement,
    value: row.clicks,
  }));
  const pageClicks: RankRow[] = (signups?.byPage.last ?? [])
    .filter((row) => row.clicks > 0)
    .map((row) => ({
      key: row.key ?? "\u0000unknown",
      label: row.key ?? UNKNOWN_CHANNEL,
      value: row.clicks,
    }));
  return (
    <div className="o-viz-grid">
      <BreakdownCard
        title="Signups"
        actions={<Scope note={scope} />}
        tabs={withFoot(
          signups ? (
            <p className="o-hub-traffic-foot">
              <span>Credited by click_id, 7 days back</span>
              <InfoTip label="How signups are credited">
                {CREDIT_INFO} {unknownText(signups)}
              </InfoTip>
            </p>
          ) : null,
          [
            {
              id: "channel",
              label: "Channel",
              content: (
                <RankList
                  rows={toRows(signups?.byChannel ?? [], true)}
                  labelHead="Entry channel"
                  valueHead="Signups"
                  title="Signups by entry channel"
                  loading={loading}
                />
              ),
            },
            {
              id: "first",
              label: "Landing",
              content: (
                <RankList
                  rows={toRows(signups?.byPage.first ?? [], false)}
                  labelHead="Landing page"
                  valueHead="Signups"
                  title="Signups by landing page"
                  loading={loading}
                />
              ),
            },
            {
              id: "last",
              label: "Clicked",
              content: (
                <RankList
                  rows={toRows(signups?.byPage.last ?? [], false)}
                  labelHead="Page clicked on"
                  valueHead="Signups"
                  title="Signups by the page clicked on"
                  loading={loading}
                />
              ),
            },
          ],
        )}
      />
      <BreakdownCard
        title="CTA clicks"
        actions={<Scope note={scope} />}
        tabs={[
          {
            id: "placement",
            label: "Placement",
            content: (
              <RankList
                rows={placements}
                labelHead="Placement"
                valueHead="Clicks"
                title="CTA clicks by placement"
                loading={loading}
                empty={
                  signups?.clicks
                    ? "No click in this period carries a placement."
                    : "No site event carried a click_id in this period."
                }
              />
            ),
          },
          {
            id: "page",
            label: "Page",
            content: (
              <RankList
                rows={pageClicks}
                labelHead="Page clicked on"
                valueHead="Clicks"
                title="CTA clicks by page"
                loading={loading}
                empty="No site event carried a click_id in this period."
              />
            ),
          },
        ]}
      />
    </div>
  );
}
