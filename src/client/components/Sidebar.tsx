import { useToolParent } from "@/client/navigation/useToolParent";
import { Link, useLocation } from "@tanstack/react-router";
import type { LinkOptions } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useLayoutEffect, useRef, useState, type ComponentType } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { hubSourcesOptions } from "@/client/features/hub/hubQueries";
import { SearchTrigger } from "@/client/features/search/GlobalSearch";
import { Wordmark } from "@/client/components/Wordmark";
import {
  ArrowsLeftRightIcon,
  CheckIcon,
  CaretLeftIcon,
  QuestionIcon,
  CreditCardIcon,
  SignOutIcon,
  GearSixIcon,
  UserIcon,
} from "@phosphor-icons/react";
import { organizationContextQueryOptions } from "@/client/features/team/organizationQueries";
import { switchOrganization } from "@/serverFunctions/organization";
import { clearLastProjectId } from "@/client/lib/active-project";
import {
  connectNavGroup,
  getProjectNavGroups,
} from "@/client/navigation/items";
// Fork addition (FORK-CHANGES.md): folding nav groups.
import { SidebarNavGroup } from "@/client/components/SidebarNavGroup";
import { ProjectSwitcher } from "@/client/features/projects/ProjectSwitcher";
import { DataforseoBalanceLink } from "@/client/features/dataforseo-usage/DataforseoBalanceLink";
import {
  SamChatListSkeleton,
  SamSidebarPanel,
} from "@/client/features/sam/SamSidebarPanel";
import { ThemePreferenceRadio } from "@/client/components/ThemePreferenceMenuItems";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { signOutAndRedirect, useSession } from "@/lib/auth-client";
import {
  isEveryAppClientAuthMode,
  isHostedClientAuthMode,
} from "@/lib/auth-mode";
import { everyAppAccountQueryOptions } from "@/client/features/every-app/everyAppAccountQueries";
import { BILLING_ROUTE } from "@/shared/billing";
import {
  Sidebar as UiSidebar,
  SidebarContent,
  SidebarFooter as UiSidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/client/components/ui/sidebar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/client/components/ui/dropdown-menu";

const navButtonClass =
  "relative text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground data-active:bg-sidebar-accent data-active:text-sidebar-accent-foreground data-active:before:absolute data-active:before:inset-y-1 data-active:before:left-0 data-active:before:w-[3px] data-active:before:rounded-r-full data-active:before:bg-primary";

function SidebarNavLink({
  icon: Icon,
  label,
  linkProps,
  placeholder = false,
  childActive = false,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  linkProps: LinkOptions;
  /** Show the row without its link, while its project is still unknown. */
  placeholder?: boolean;
  childActive?: boolean;
}) {
  const { setOpenMobile } = useSidebar();
  const row = (isActive: boolean) => (
    <SidebarMenuButton
      render={<span />}
      isActive={isActive}
      aria-disabled={placeholder || undefined}
      className={navButtonClass}
    >
      <Icon className="size-4" />
      <span>{label}</span>
    </SidebarMenuButton>
  );
  return (
    <SidebarMenuItem>
      {placeholder ? (
        row(false)
      ) : (
        <Link
          {...linkProps}
          activeOptions={{
            exact: false,
            includeSearch: false,
            ...linkProps.activeOptions,
          }}
          onClick={() => setOpenMobile(false)}
          inactiveProps={childActive ? { "aria-current": "page" } : undefined}
        >
          {({ isActive }) => row(isActive || childActive)}
        </Link>
      )}
    </SidebarMenuItem>
  );
}

export function Sidebar({
  projectId,
  projectPending,
  ready,
  onSearch,
}: {
  onSearch?: () => void;
  projectId: string | null;
  /** No project is known yet, but the projects list may still name one. */
  projectPending: boolean;
  /** The session is confirmed, so the sidebar's own data can load. */
  ready: boolean;
}) {
  // Reserve the project navigation while projects load.
  const navPlaceholder = projectId === null && projectPending;
  const hub = useQuery({
    ...hubSourcesOptions(projectId ?? ""),
    enabled: ready && !!projectId,
  });
  const revenue = hub.data?.sources.some(
    (s) => s.area === "revenue" && s.connected,
  );
  const navGroups =
    projectId !== null || navPlaceholder
      ? getProjectNavGroups(projectId ?? "", revenue)
      : [connectNavGroup];
  const { pathname } = useLocation();
  const activeParent = useToolParent(projectId, revenue);
  const { setOpenMobile, openMobile } = useSidebar();
  const nav = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    // Wait for the drawer and any reopened group to take their full height.
    const menu = nav.current;
    if (!menu) return;
    const reveal = () =>
      menu.querySelector("[data-active]")?.scrollIntoView({ block: "nearest" });
    const observer = new ResizeObserver(reveal);
    observer.observe(menu);
    return () => observer.disconnect();
  }, [pathname, openMobile, navPlaceholder]);
  // The chat list replaces navigation on Sam routes.
  const onSamRoute = pathname.includes("/sam");

  return (
    <UiSidebar variant="inset" collapsible="offcanvas" className="md:!p-0">
      <SidebarHeader
        className={cn("gap-0 px-2 pb-1", everyApp ? "pt-2" : "pt-3")}
      >
        {everyApp ? <EveryAppLink /> : null}
        <Link
          to="/"
          onClick={() => setOpenMobile(false)}
          className="o-brand o-brand-sm px-2 pb-3 pt-0.5"
        >
          <Wordmark />
        </Link>
        <ProjectSwitcher
          activeProjectId={projectId}
          ready={ready}
          onCloseDrawer={() => setOpenMobile(false)}
        />
        {projectId || navPlaceholder ? (
          <SearchTrigger onSearch={onSearch} />
        ) : null}
      </SidebarHeader>

      <SidebarContent>
        {onSamRoute && projectId ? (
          ready ? (
            <SamSidebarPanel
              projectId={projectId}
              onNavigate={() => setOpenMobile(false)}
            />
          ) : (
            <div className="px-2 py-1">
              <SamChatListSkeleton />
            </div>
          )
        ) : (
          <nav
            ref={nav}
            aria-label="Main navigation"
            aria-busy={navPlaceholder || undefined}
          >
            {/* Fork addition (FORK-CHANGES.md): groups fold. */}
            {navGroups.map((group) => (
              <SidebarNavGroup
                key={group.label}
                label={group.label}
                items={group.items}
              >
                <SidebarMenu>
                  {group.items.map((item) => {
                    const { icon, label, ...linkProps } = item;
                    return (
                      <SidebarNavLink
                        key={linkProps.to}
                        icon={icon}
                        label={label}
                        linkProps={linkProps}
                        placeholder={navPlaceholder}
                        childActive={activeParent === linkProps.to}
                      />
                    );
                  })}
                </SidebarMenu>
              </SidebarNavGroup>
            ))}
          </nav>
        )}
      </SidebarContent>
      <AccountFooter ready={ready} />
    </UiSidebar>
  );
}

// Behind an Every App gateway, which owns sign-in, organizations, teams and
// billing: the sidebar's first row links back to the gateway, and the footer
// holds help and OpenSEO settings.
const everyApp = isEveryAppClientAuthMode();

/**
 * The way back up, first in the sidebar as in every Every App app. The row
 * keeps its height while the gateway's URL loads so the header doesn't jump.
 */
function EveryAppLink() {
  const accountQuery = useQuery(everyAppAccountQueryOptions());
  const gatewayUrl = accountQuery.data?.gatewayUrl;
  if (!accountQuery.isPending && !gatewayUrl) return null;
  return (
    <a
      href={gatewayUrl ?? undefined}
      aria-label="Back to Every App"
      className={cn(
        "mb-1 inline-flex h-7 w-fit items-center gap-0.5 rounded-md pl-0.5 pr-2 text-sm text-sidebar-foreground/60 transition-colors hover:text-sidebar-foreground",
        accountQuery.isPending && "invisible",
      )}
    >
      <CaretLeftIcon className="size-4" aria-hidden />
      <span>Every App</span>
    </a>
  );
}

function AccountFooter({ ready }: { ready: boolean }) {
  const { data: session } = useSession();
  const { setOpenMobile } = useSidebar();
  const everyAppAccountQuery = useQuery({
    ...everyAppAccountQueryOptions(),
    enabled: everyApp,
  });
  const email = everyApp
    ? everyAppAccountQuery.data?.email
    : session?.user?.email;
  const [isSwitching, setIsSwitching] = useState(false);
  const orgContextQuery = useQuery({
    ...organizationContextQueryOptions(),
    enabled: Boolean(email) && !everyApp,
  });
  const organizations = everyApp
    ? []
    : (orgContextQuery.data?.organizations ?? []);
  const activeOrganizationId = orgContextQuery.data?.organizationId;

  async function handleSwitchOrganization(organizationId: string) {
    if (isSwitching || organizationId === activeOrganizationId) return;
    setIsSwitching(true);
    try {
      await switchOrganization({ data: { organizationId } });
      // The remembered project belongs to the old workspace; without this,
      // "/" would open it before the access check bounces back.
      clearLastProjectId();
      window.location.assign("/");
    } catch (error) {
      toast.error(getStandardErrorMessage(error));
      setIsSwitching(false);
    }
  }

  return (
    <UiSidebarFooter className="gap-0 border-t border-sidebar-border pb-safe">
      <SidebarMenu>
        {/* Fork addition (FORK-CHANGES.md): no Help & Community (support)
            link when self-hosted. */}
        {isHostedClientAuthMode() ? (
          <SidebarNavLink
            icon={QuestionIcon}
            label="Help & Community"
            linkProps={{ to: "/support" }}
          />
        ) : (
          <DataforseoBalanceLink ready={ready} />
        )}
        {everyApp ? (
          <SidebarNavLink
            icon={GearSixIcon}
            label="Settings"
            linkProps={{ to: "/settings" }}
          />
        ) : email ? (
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <SidebarMenuButton
                    className={navButtonClass}
                    aria-label="Open account menu"
                  />
                }
              >
                <UserIcon className="size-4" />
                <span className="truncate" data-ph-mask>
                  {email}
                </span>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" className="w-56">
                {organizations.length > 1 ? (
                  <>
                    <DropdownMenuGroup>
                      <DropdownMenuLabel className="flex items-center gap-1.5">
                        <ArrowsLeftRightIcon className="size-3" />
                        Organization
                      </DropdownMenuLabel>
                      {organizations.map((organization) => (
                        <DropdownMenuItem
                          key={organization.organizationId}
                          disabled={isSwitching}
                          onClick={() =>
                            void handleSwitchOrganization(
                              organization.organizationId,
                            )
                          }
                        >
                          <span className="truncate">
                            {organization.organizationName}
                          </span>
                          {organization.organizationId ===
                          activeOrganizationId ? (
                            <CheckIcon className="ml-auto size-4" />
                          ) : null}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator />
                  </>
                ) : null}
                <DropdownMenuItem
                  render={
                    <Link to="/settings" onClick={() => setOpenMobile(false)} />
                  }
                >
                  <GearSixIcon className="size-4" />
                  Settings
                </DropdownMenuItem>
                {isHostedClientAuthMode() ? (
                  <DropdownMenuItem
                    render={
                      <Link
                        to={BILLING_ROUTE}
                        onClick={() => setOpenMobile(false)}
                      />
                    }
                  >
                    <CreditCardIcon className="size-4" />
                    Billing
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Theme</DropdownMenuLabel>
                  <div className="px-1 pb-1">
                    <ThemePreferenceRadio />
                  </div>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => signOutAndRedirect()}
                >
                  <SignOutIcon className="size-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        ) : ready ? (
          <SidebarNavLink
            icon={GearSixIcon}
            label="Settings"
            linkProps={{ to: "/settings" }}
          />
        ) : (
          // The account row's slot while the session loads.
          <SidebarMenuItem>
            <div className="flex h-8 items-center gap-2 px-2" aria-hidden>
              <span className="o-ghost" style={{ width: 16, height: 16 }} />
              <span className="o-ghost" style={{ width: "60%", height: 10 }} />
            </div>
          </SidebarMenuItem>
        )}
      </SidebarMenu>
    </UiSidebarFooter>
  );
}
