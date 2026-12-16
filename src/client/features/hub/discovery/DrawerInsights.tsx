import { cssVars } from "@/client/components/optic";
import {
  SEVERITY_COLOR,
  type DiscoveryInboxData,
  type InboxItem,
} from "./discoveryQueries";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): the
// open inbox insights that name this page, in the page drawer. Acting on
// them stays in the inbox.

export function insightsFor(
  inbox: DiscoveryInboxData | undefined,
  path: string,
): InboxItem[] {
  return (inbox?.open ?? []).filter(
    (item) =>
      item.path === path ||
      (item.evidence.pages ?? []).some((page) => page.path === path),
  );
}

export function DrawerInsights({ items }: { items: InboxItem[] }) {
  if (items.length === 0) return null;
  return (
    <section className="o-disc-sec" aria-labelledby="disc-insights">
      <div className="o-disc-sec-head">
        <h3 id="disc-insights">In the inbox</h3>
      </div>
      <ul className="o-disc-mini-list">
        {items.map((item) => (
          <li key={item.id}>
            <span
              className="o-disc-sev"
              style={cssVars({ "--c": SEVERITY_COLOR[item.severity] ?? "" })}
            >
              <i aria-hidden />
            </span>
            <span className="min-w-0">
              <strong>{item.title}</strong>
              {item.body ? <span title={item.body}>{item.body}</span> : null}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
