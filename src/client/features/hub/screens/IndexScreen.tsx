import { ListChecksIcon } from "@phosphor-icons/react";
import { Panel, SectionMessage } from "@/client/components/optic";
import { HubScreen } from "../HubScreen";

// Seenly growth hub: the Index screen. OWNED BY AREA B: build the screen's
// content inside HubScreen's children; the frame already shows the Connect
// state until a index connector is connected.

export function IndexScreen({ projectId }: { projectId: string }) {
  return (
    <HubScreen
      projectId={projectId}
      area="index"
      title="Index"
      description="Whether Google and Bing have indexed each page, and how AI search shows it."
      icon={ListChecksIcon}
    >
      {() => (
        <Panel>
          <SectionMessage icon={ListChecksIcon} title="Data is syncing">
            This screen is being built.
          </SectionMessage>
        </Panel>
      )}
    </HubScreen>
  );
}
