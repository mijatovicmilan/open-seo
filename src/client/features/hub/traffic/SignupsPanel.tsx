import { useState } from "react";
import { CursorClickIcon, InfoIcon } from "@phosphor-icons/react";
import {
  DataGrid,
  fmtInt,
  Panel,
  PanelHead,
  Seg,
  SectionMessage,
  type GridColumn,
} from "@/client/components/optic";
import { UNKNOWN_CHANNEL } from "@/types/schemas/hub-traffic";
import { channelColor, percent, type TrafficOverview } from "./trafficQueries";

// Seenly growth hub, Traffic (fork feature, see FORK-CHANGES.md): signups
// credited to the CTA click that led to them, by the visit's entry channel
// or by page (the landing page: first-page credit; the page clicked on:
// last-page credit). Signups no click explains stay in the table as
// Unknown, and the note says why.

type View = "channel" | "first" | "last";
type Signups = TrafficOverview["signups"];
type Row = { key: string | null; clicks: number; signups: number };

const VIEWS: { value: View; label: string }[] = [
  { value: "channel", label: "Entry channel" },
  { value: "first", label: "First page" },
  { value: "last", label: "Last page" },
];

const KEY_HEADER: Record<View, string> = {
  channel: "Entry channel",
  first: "Landing page",
  last: "Page clicked on",
};

function columns(view: View, total: number): GridColumn<Row>[] {
  return [
    {
      id: "key",
      header: KEY_HEADER[view],
      width: "minmax(180px, 1fr)",
      cell: (row) => {
        const label = row.key ?? UNKNOWN_CHANNEL;
        const unknown = row.key === null || row.key === UNKNOWN_CHANNEL;
        return (
          <span
            className={`flex min-w-0 items-center gap-2 ${unknown ? "text-(--o-ink-2)" : ""}`}
            title={label}
          >
            {view === "channel" ? (
              <span
                className="o-dot"
                style={{ background: channelColor(label) }}
              />
            ) : null}
            <span className="truncate">{label}</span>
          </span>
        );
      },
    },
    {
      id: "clicks",
      header: "CTA clicks",
      width: "104px",
      align: "end",
      help: "Site events with a click_id in this range, first per click_id.",
      cell: (row) => fmtInt(row.clicks),
    },
    {
      id: "signups",
      header: "Signups",
      width: "96px",
      align: "end",
      help: "account_created events in this range, first per click_id, credited to a click at most 7 days before.",
      cell: (row) => fmtInt(row.signups),
    },
    {
      id: "share",
      header: "Share",
      width: "80px",
      align: "end",
      hideBelow: 520,
      help: "Share of the range's signups.",
      cell: (row) => percent(row.signups, total),
    },
  ];
}

function UnknownNote({ signups }: { signups: Signups }) {
  const unknown = signups.noClickId + signups.unmatched;
  if (signups.signups === 0) return null;
  const parts = [
    signups.noClickId > 0
      ? `${fmtInt(signups.noClickId)} came without a click_id (not from a CTA on the site)`
      : null,
    signups.unmatched > 0
      ? `${fmtInt(signups.unmatched)} had no CTA click in the 7 days before`
      : null,
  ].filter(Boolean);
  return (
    <p className="o-notice mx-(--o-pad) mb-(--o-pad)" role="status">
      <InfoIcon aria-hidden />
      <span>
        {unknown === 0
          ? "Every signup in this range is credited to a CTA click."
          : `${fmtInt(unknown)} of ${fmtInt(signups.signups)} signups (${percent(unknown, signups.signups)}) are Unknown: ${parts.join("; ")}.`}
      </span>
    </p>
  );
}

export function SignupsPanel({
  overview,
  loading,
}: {
  overview: TrafficOverview | undefined;
  loading: boolean;
}) {
  const [view, setView] = useState<View>("channel");
  const signups = overview?.signups;
  const rows: Row[] = signups
    ? view === "channel"
      ? signups.byChannel
      : signups.byPage[view]
    : [];
  const empty = signups && signups.signups === 0 && signups.clicks === 0;

  return (
    <Panel labelledBy="traffic-signups">
      <PanelHead
        id="traffic-signups"
        title="Signups"
        count={signups ? fmtInt(signups.signups) : null}
        actions={
          <Seg
            label="Credit signups by"
            size="sm"
            value={view}
            onChange={setView}
            options={VIEWS}
          />
        }
      />
      {empty ? (
        <SectionMessage
          icon={CursorClickIcon}
          title="No CTA clicks or signups in this range"
          divider
        >
          Signups are credited through a click_id: any site event that carries a
          click_id property (with its placement) is the click, and the app sends
          account_created with the same click_id.
        </SectionMessage>
      ) : (
        <>
          <DataGrid
            label="Signups"
            columns={columns(view, signups?.signups ?? 0)}
            rows={rows}
            getRowId={(row) => row.key ?? "\u0000unknown"}
            loading={loading ? 4 : false}
          />
          {signups ? <UnknownNote signups={signups} /> : null}
        </>
      )}
    </Panel>
  );
}
