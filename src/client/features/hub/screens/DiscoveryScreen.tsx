import { CompassIcon } from "@phosphor-icons/react";
import { Panel, SectionMessage } from "@/client/components/optic";
import { HubScreen } from "../HubScreen";

// Seenly growth hub: the Discovery screen. OWNED BY DISCOVERY (after the area implementers): build the screen's
// content inside HubScreen's children; the frame already shows the Connect
// state until a core connector is connected.

export function DiscoveryScreen({ projectId }: { projectId: string }) {
  return (
    <HubScreen
      projectId={projectId}
      area="core"
      title="Discovery"
      description="Who comes to each page, from where and why, with what changed."
      icon={CompassIcon}
    >
      {() => (
        <Panel>
          <SectionMessage icon={CompassIcon} title="Data is syncing">
            This screen is being built.
          </SectionMessage>
        </Panel>
      )}
    </HubScreen>
  );
}
