import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { WalletIcon } from "@phosphor-icons/react";
import { cn } from "cn";
import {
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/client/components/ui/sidebar";
import { getDataforseoBalance } from "@/serverFunctions/dataforseo-usage";

// Fork feature (FORK-CHANGES.md): the DataForSEO account balance, always in
// the sidebar. The call is free, so it is asked again every minute.

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

/** Below this the amount turns to the warning color. */
const LOW_BALANCE_USD = 5;

export function DataforseoBalanceLink({ ready }: { ready: boolean }) {
  const { setOpenMobile } = useSidebar();
  const query = useQuery({
    queryKey: ["dataforseoBalance"],
    queryFn: () => getDataforseoBalance(),
    enabled: ready,
    refetchInterval: 60_000,
  });
  const balance = query.data?.balanceUsd ?? null;
  // No key, or a gateway that hides the account: no row.
  if (balance === null && !query.isPending) return null;
  return (
    <SidebarMenuItem>
      <Link to="/settings/dataforseo" onClick={() => setOpenMobile(false)}>
        <SidebarMenuButton
          render={<span />}
          aria-label="DataForSEO balance"
          className="text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
        >
          <WalletIcon className="size-4" />
          <span>DataForSEO</span>
          {balance === null ? (
            <span
              className="o-ghost ml-auto"
              style={{ width: 44, height: 10 }}
              aria-hidden
            />
          ) : (
            <span
              className={cn(
                "ml-auto font-medium tabular-nums text-sidebar-foreground",
                balance < LOW_BALANCE_USD && "text-[var(--o-warn)]",
              )}
            >
              {usd.format(balance)}
            </span>
          )}
        </SidebarMenuButton>
      </Link>
    </SidebarMenuItem>
  );
}
