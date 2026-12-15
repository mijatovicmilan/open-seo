import { CurrencyCircleDollarIcon } from "@phosphor-icons/react";
import { Panel, SectionMessage } from "@/client/components/optic";
import { HubScreen } from "../HubScreen";

// Seenly growth hub: the Revenue screen. OWNED BY AREA E: build the screen's
// content inside HubScreen's children; the frame already shows the Connect
// state until a revenue connector is connected.

export function RevenueScreen({ projectId }: { projectId: string }) {
  return (
    <HubScreen
      projectId={projectId}
      area="revenue"
      title="Revenue"
      description="New subscriptions, trials, revenue and refunds per day."
      icon={CurrencyCircleDollarIcon}
    >
      {() => (
        <Panel>
          <SectionMessage
            icon={CurrencyCircleDollarIcon}
            title="Data is syncing"
          >
            This screen is being built.
          </SectionMessage>
        </Panel>
      )}
    </HubScreen>
  );
}
