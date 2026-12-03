"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { explorerAddress } from "@secondline/protocol";

import {
  Add01Icon,
  DashboardSquare01Icon,
  Icon,
  LinkSquare02Icon,
  SecurityCheckIcon,
  SidebarLeft01Icon,
  SidebarLeftIcon,
} from "@/components/icon";
import { OrvaneMark } from "@/components/orv";
import { configuredTargets, deployments, type EscrowTarget } from "@/lib/deployment";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/orders", label: "Orders", icon: DashboardSquare01Icon, exact: true },
  { to: "/orders/new", label: "New order", icon: Add01Icon, exact: false },
  { to: "/proof", label: "Proof", icon: SecurityCheckIcon, exact: false },
] as const;

function NavItem({ to, icon, label, active, collapsed }: {
  to: string;
  icon: Parameters<typeof Icon>[0]["icon"];
  label: string;
  active: boolean;
  collapsed: boolean;
}) {
  return (
    <Link
      href={to}
      title={collapsed ? label : undefined}
      aria-current={active ? "page" : undefined}
      aria-label={collapsed ? label : undefined}
      className={cn(
        "flex items-center text-sidebar-foreground transition-colors duration-150 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
        active ? "cursor-default bg-sidebar-accent text-sidebar-accent-foreground" : "cursor-pointer",
        collapsed ? "size-8 justify-center rounded-md" : "h-8 w-full gap-3 rounded-lg px-3 text-[13px] font-medium tracking-[-0.01em]",
      )}
    >
      <Icon icon={icon} className="size-4 shrink-0" />
      <span className={collapsed ? "sr-only" : "truncate"}>{label}</span>
    </Link>
  );
}

function EscrowLink({ target, label }: { target: EscrowTarget; label: string }) {
  const url = explorerAddress(target.chain, target.address);
  if (url === undefined) return <p className="truncate px-3 font-mono text-[12px] text-orv-ink-2" title={target.address}>{target.address}</p>;
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="flex h-8 items-center gap-3 rounded-lg px-3 text-[13px] font-medium text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
    >
      <Icon icon={LinkSquare02Icon} className="size-4 shrink-0" />
      <span className="truncate">{label}</span>
    </a>
  );
}

function ChainNav({ collapsed }: { collapsed: boolean }) {
  if (collapsed) return null;
  const targets = configuredTargets(deployments);
  return (
    <div className="flex flex-col gap-1 px-2 pt-2">
      <p className="px-3 pb-1 t-mono-eyebrow text-[11px] text-orv-ink-2">{deployments.chain.name}</p>
      {targets.length === 0 ? (
        <p className="px-3 text-[12px] leading-[1.4] text-orv-ink-2">Escrow not deployed yet. Actions stay disabled.</p>
      ) : (
        targets.map((target) => (
          <EscrowLink key={target.version} target={target} label={targets.length === 1 ? "Escrow contract" : `Escrow contract ${target.version}`} />
        ))
      )}
    </div>
  );
}

export function Sidebar({ collapsed, collapsible = true, onCollapsedChange }: {
  collapsed: boolean;
  collapsible?: boolean;
  onCollapsedChange?: (next: boolean) => void;
}) {
  const pathname = usePathname();
  return (
    <aside
      data-collapsed={collapsed ? "true" : "false"}
      className={cn(
        "flex h-full min-w-0 shrink-0 flex-col overflow-hidden border-e border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 ease-out",
        collapsed ? "w-12" : "w-[var(--chat-sidebar-width)]",
      )}
    >
      <div className={cn("flex h-14 shrink-0 items-center", collapsed ? "justify-center px-1" : "gap-1 px-3")}>
        <Link href="/" aria-label="SECONDLINE" className="flex min-w-0 flex-1 items-center gap-3 rounded outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
          <OrvaneMark size={20} className="shrink-0" />
          {collapsed ? null : <span className="truncate text-sm font-semibold text-sidebar-accent-foreground">SECONDLINE</span>}
        </Link>
      </div>
      <nav aria-label="Navigation" className={cn("flex min-h-0 flex-1 flex-col", collapsed ? "items-center gap-1 px-1 py-2" : "pt-1")}>
        <div className={cn("flex flex-col gap-0.5", collapsed ? "items-center" : "px-2 pb-4")}>
          {NAV.map((item) => (
            <NavItem
              key={item.to}
              to={item.to}
              icon={item.icon}
              label={item.label}
              collapsed={collapsed}
              active={item.exact ? pathname === item.to : pathname.startsWith(item.to)}
            />
          ))}
        </div>
        <ChainNav collapsed={collapsed} />
      </nav>
      <div className="mt-auto shrink-0 border-t border-sidebar-border p-2">
        <div className={cn(collapsed ? "flex flex-col items-center gap-1" : "flex items-center gap-1")}>
          {collapsed ? null : (
            <p className="min-w-0 flex-1 px-3 text-[12px] leading-[1.35] text-orv-ink-2">Pilot · not audited · capped deposits</p>
          )}
          {collapsible ? (
            <button
              type="button"
              onClick={() => onCollapsedChange?.(!collapsed)}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="flex size-8 shrink-0 items-center justify-center rounded-md text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
            >
              <Icon icon={collapsed ? SidebarLeftIcon : SidebarLeft01Icon} className="size-4" />
            </button>
          ) : null}
        </div>
      </div>
    </aside>
  );
}
