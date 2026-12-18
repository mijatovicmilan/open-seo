import { Engagement } from "./Engagement";
export function Retention({ projectId }: { projectId: string }) {
  return <Engagement projectId={projectId} retention />;
}
