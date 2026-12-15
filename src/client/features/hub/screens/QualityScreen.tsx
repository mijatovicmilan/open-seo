import { GaugeIcon } from "@phosphor-icons/react";
import { Panel, SectionMessage } from "@/client/components/optic";
import { HubScreen } from "../HubScreen";

// Seenly growth hub: the Quality screen. OWNED BY AREA F: build the screen's
// content inside HubScreen's children; the frame already shows the Connect
// state until a quality connector is connected.

export function QualityScreen({ projectId }: { projectId: string }) {
  return (
    <HubScreen
      projectId={projectId}
      area="quality"
      title="Quality"
      description="Core Web Vitals from real visitors, errors and releases."
      icon={GaugeIcon}
    >
      {() => (
        <Panel>
          <SectionMessage icon={GaugeIcon} title="Data is syncing">
            This screen is being built.
          </SectionMessage>
        </Panel>
      )}
    </HubScreen>
  );
}
