import { StorefrontIcon } from "@phosphor-icons/react";
import { Panel, SectionMessage } from "@/client/components/optic";
import { HubScreen } from "../HubScreen";

// Seenly growth hub: the Stores screen. OWNED BY AREA D: build the screen's
// content inside HubScreen's children; the frame already shows the Connect
// state until a stores connector is connected.

export function StoresScreen({ projectId }: { projectId: string }) {
  return (
    <HubScreen
      projectId={projectId}
      area="stores"
      title="Stores"
      description="App Store and Google Play visits and downloads by source and campaign."
      icon={StorefrontIcon}
    >
      {() => (
        <Panel>
          <SectionMessage icon={StorefrontIcon} title="Data is syncing">
            This screen is being built.
          </SectionMessage>
        </Panel>
      )}
    </HubScreen>
  );
}
