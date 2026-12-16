import { AppleLogoIcon, GooglePlayLogoIcon } from "@phosphor-icons/react";
import { cssVars, Panel, PanelHead } from "@/client/components/optic";
import { Ghost, InfoTip } from "@/client/features/dashboard/parts";
import { fmtCount, fmtPercent } from "../viz/format";
import {
  CONVERSION,
  rate,
  STORE_COLOR,
  STORE_LABEL,
  STORE_STAGES,
  type StoreId,
  type StoreSummaryData,
} from "./storesQueries";

// Seenly growth hub, Stores (fork feature, see FORK-CHANGES.md): one small
// funnel per store, side by side: its own stages as horizontal bars, the
// step rate between them and the store's conversion. The two are never
// added up; Google Play has no impressions, so its funnel has one stage
// fewer.

export const STORE_ICON: Record<StoreId, typeof AppleLogoIcon> = {
  app_store: AppleLogoIcon,
  google_play: GooglePlayLogoIcon,
};

function Funnel({ store }: { store: StoreSummaryData }) {
  const stages = STORE_STAGES[store.store];
  const top = Math.max(
    1,
    ...stages.map((stage) => store.totals[stage.key] ?? 0),
  );
  const conversion = CONVERSION[store.store];
  const Icon = STORE_ICON[store.store];
  return (
    <section
      className="o-biz-funnel"
      aria-label={`${STORE_LABEL[store.store]} funnel`}
      style={cssVars({ "--c": STORE_COLOR[store.store] })}
    >
      <header className="o-biz-funnel-head">
        <Icon aria-hidden />
        <span>{STORE_LABEL[store.store]}</span>
        <span className="o-grow" />
        <span className="o-biz-funnel-rate o-tnum">
          {fmtPercent(
            rate(store.totals.downloads, store.totals[conversion.of]),
          )}
        </span>
        <InfoTip label={`About ${conversion.label}`}>{conversion.info}</InfoTip>
      </header>
      <ol className="o-biz-stages">
        {stages.map((stage, index) => {
          const value = store.totals[stage.key];
          const before = index > 0 ? stages[index - 1] : undefined;
          return (
            <li key={stage.key} className="o-biz-stage">
              {before ? (
                <span className="o-biz-step o-tnum">
                  {fmtPercent(rate(value, store.totals[before.key]))} of{" "}
                  {before.label.toLowerCase()}
                </span>
              ) : null}
              <div className="o-biz-stage-row">
                <span className="o-biz-stage-label">{stage.label}</span>
                <span className="o-biz-stage-value o-tnum">
                  {fmtCount(value)}
                </span>
              </div>
              <span className="o-biz-stage-track" aria-hidden>
                <span
                  className="o-biz-stage-bar"
                  style={{
                    width: `${Math.max(0.6, ((value ?? 0) / top) * 100)}%`,
                  }}
                />
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function GhostFunnel() {
  return (
    <section className="o-biz-funnel" aria-hidden>
      <header className="o-biz-funnel-head">
        <Ghost width={96} height={12} />
      </header>
      <ol className="o-biz-stages">
        {[0, 1, 2].map((index) => (
          <li key={index} className="o-biz-stage">
            {index > 0 ? (
              <span className="o-biz-step">
                <Ghost width={88} height={8} />
              </span>
            ) : null}
            <div className="o-biz-stage-row">
              <Ghost width={120} height={10} />
            </div>
            <span className="o-biz-stage-track" />
          </li>
        ))}
      </ol>
    </section>
  );
}

export function StoreFunnels({
  stores,
  connected,
}: {
  /** undefined while the first answer loads. */
  stores: StoreSummaryData[] | undefined;
  /** How many stores are connected: the ghosts while loading. */
  connected: number;
}) {
  const count = stores?.length ?? connected;
  return (
    <Panel labelledBy="stores-funnels">
      <PanelHead id="stores-funnels" title="Store funnels" />
      <div className="o-biz-funnels" data-n={count}>
        {stores
          ? stores.map((store) => <Funnel key={store.store} store={store} />)
          : Array.from({ length: count }, (_, index) => (
              <GhostFunnel key={index} />
            ))}
      </div>
    </Panel>
  );
}
