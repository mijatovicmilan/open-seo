import { UsersThreeIcon } from "@phosphor-icons/react";
import { Panel, SectionMessage } from "@/client/components/optic";
import { HubScreen } from "../HubScreen";

// Seenly growth hub: the Traffic screen. OWNED BY AREA C: build the screen's
// content inside HubScreen's children; the frame already shows the Connect
// state until a traffic connector is connected.

export function TrafficScreen({ projectId }: { projectId: string }) {
  return (
    <HubScreen
      projectId={projectId}
      area="traffic"
      title="Traffic"
      description="Visits per page and channel, AI assistants included, and the signups they lead to."
      icon={UsersThreeIcon}
    >
      {() => (
        <Panel>
          <SectionMessage icon={UsersThreeIcon} title="Data is syncing">
            This screen is being built.
          </SectionMessage>
        </Panel>
      )}
    </HubScreen>
  );
}
