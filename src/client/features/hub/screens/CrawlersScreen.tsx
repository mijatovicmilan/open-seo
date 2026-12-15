import { RobotIcon } from "@phosphor-icons/react";
import { Panel, SectionMessage } from "@/client/components/optic";
import { HubScreen } from "../HubScreen";

// Seenly growth hub: the Crawlers screen. OWNED BY AREA A: build the screen's
// content inside HubScreen's children; the frame already shows the Connect
// state until a crawlers connector is connected.

export function CrawlersScreen({ projectId }: { projectId: string }) {
  return (
    <HubScreen
      projectId={projectId}
      area="crawlers"
      title="Crawlers"
      description="Which search engines and AI crawlers read which pages, and what they got back."
      icon={RobotIcon}
    >
      {() => (
        <Panel>
          <SectionMessage icon={RobotIcon} title="Data is syncing">
            This screen is being built.
          </SectionMessage>
        </Panel>
      )}
    </HubScreen>
  );
}
