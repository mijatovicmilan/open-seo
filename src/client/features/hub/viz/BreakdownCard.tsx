// Seenly growth hub, charts (fork feature, see FORK-CHANGES.md): one
// breakdown panel (Sources | Pages, Countries | Map, Devices | Browsers |
// OS). The title on the left, the tabs as a segmented control on the
// right; the chosen tab is kept while the card is mounted.
import { type ReactNode, useId, useState } from "react";
import { Panel, PanelHead, Seg } from "@/client/components/optic";

export type BreakdownTab = {
  id: string;
  label: string;
  /** A RankList, a CountryList, a WorldMap or anything else. Only the
   *  chosen tab is mounted, so a lazy map loads when its tab opens. */
  content: ReactNode;
  /** A quiet note after the card's actions while this tab is shown. */
  note?: ReactNode;
};

/**
 * - `title`: the panel's title ("Countries").
 * - `tabs`: one or more; a single tab shows no control.
 * - `initialTab`: the tab shown first (the first one by default).
 * - `actions`: quiet controls after the tabs (an export, a link).
 */
export function BreakdownCard({
  title,
  tabs,
  initialTab,
  actions,
}: {
  title: string;
  tabs: BreakdownTab[];
  initialTab?: string;
  actions?: ReactNode;
}) {
  const id = useId();
  const [tab, setTab] = useState(initialTab ?? tabs[0]?.id ?? "");
  const shown = tabs.find((entry) => entry.id === tab) ?? tabs[0];
  return (
    <Panel className="o-viz-card" labelledBy={id}>
      <PanelHead
        id={id}
        title={title}
        actions={
          <>
            {tabs.length > 1 ? (
              <Seg
                size="sm"
                label={`${title} view`}
                value={shown?.id ?? ""}
                onChange={setTab}
                options={tabs.map((entry) => ({
                  value: entry.id,
                  label: entry.label,
                }))}
              />
            ) : null}
            {actions}
            {shown?.note}
          </>
        }
      />
      <div className="o-viz-card-body">{shown?.content}</div>
    </Panel>
  );
}
