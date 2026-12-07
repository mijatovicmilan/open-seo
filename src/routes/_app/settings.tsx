import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { isHostedClientAuthMode, usesBetterAuthClient } from "@/lib/auth-mode";
import { pageHead } from "@/client/lib/pageHead";
import {
  NavSeg,
  navLinkActive,
  WorkspacePage,
} from "@/client/features/settings/optic/layout";

export const Route = createFileRoute("/_app/settings")({
  head: () => pageHead("Settings"),
  component: SettingsLayout,
});

// Account-level settings, tabbed like project settings. Personal = the
// signed-in user (theme, API keys, analytics); Organization = the active org
// (team). Billing keeps its own page — it's linked from paywalls all over.
function SettingsLayout() {
  // Access / no-auth self-host has no memberships — the organization tab
  // would 404.
  const hasOrganization = usesBetterAuthClient();

  return (
    <WorkspacePage
      title="Settings"
      nav={
        <NavSeg label="Settings sections">
          <Link
            to="/settings"
            activeOptions={{ exact: true }}
            activeProps={navLinkActive}
          >
            Personal
          </Link>
          {/* Fork addition (FORK-CHANGES.md): agent setup moved here from the sidebar. */}
          <Link to="/settings/agent" activeProps={navLinkActive}>
            Agent setup
          </Link>
          {/* Fork addition (FORK-CHANGES.md): self-hosted installs pay
              DataForSEO directly; the hosted app has its own billing page. */}
          {isHostedClientAuthMode() ? null : (
            <Link to="/settings/dataforseo" activeProps={navLinkActive}>
              DataForSEO usage
            </Link>
          )}
          {hasOrganization ? (
            <Link to="/settings/organization" activeProps={navLinkActive}>
              Organization
            </Link>
          ) : null}
        </NavSeg>
      }
    >
      <Outlet />
    </WorkspacePage>
  );
}
