"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { Chip } from "@/components/orv";
import { createTarget, deployments } from "@/lib/deployment";

import { Crumbs } from "./Crumbs";
import { MobileAppBar } from "./MobileAppBar";
import { Sidebar } from "./Sidebar";
import { WalletButton } from "./WalletButton";

const deployed = createTarget(deployments) !== null;

export function Layout({ children }: { readonly children: ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);
  return (
    <div className="chat-layout-shell flex h-screen w-full overflow-hidden bg-background text-foreground">
      <div className="hidden md:block">
        <Sidebar collapsed={collapsed} onCollapsedChange={setCollapsed} />
      </div>
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <button type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)} className="absolute inset-0 bg-black/30" />
          <div className="relative h-full w-[var(--chat-sidebar-width)]">
            <Sidebar collapsed={false} collapsible={false} />
          </div>
        </div>
      ) : null}
      <div className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        <MobileAppBar
          className="md:ps-4"
          onOpenNavigation={() => setMobileOpen(true)}
          title={<Crumbs />}
          actions={
            <>
              <span className="max-[809.98px]:hidden">
                <Chip tone={deployed ? "success" : "warning"} dot>
                  {deployed ? deployments.chain.name : "Not deployed"}
                </Chip>
              </span>
              <WalletButton />
            </>
          }
        />
        <main className="min-w-0 flex-1 overflow-y-auto overscroll-contain">{children}</main>
      </div>
    </div>
  );
}
