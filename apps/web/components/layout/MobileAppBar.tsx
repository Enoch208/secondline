import type { ReactNode } from "react";

import { Icon, Menu01Icon } from "@/components/icon";
import { cn } from "@/lib/utils";

interface MobileAppBarProps {
  onOpenNavigation: () => void;
  title?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

export function MobileAppBar({ onOpenNavigation, title, actions, className }: MobileAppBarProps) {
  return (
    <header
      data-mobile-app-bar=""
      className={cn("flex h-12 shrink-0 items-center gap-2 border-b border-border bg-background px-2", className)}
    >
      <button
        type="button"
        className="flex size-8 items-center justify-center rounded-md text-foreground hover:bg-accent md:hidden"
        onClick={onOpenNavigation}
        aria-label="Open navigation"
      >
        <Icon icon={Menu01Icon} className="size-4" />
      </button>
      <div className="flex min-w-0 flex-1 items-center truncate text-sm font-medium">{title}</div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  );
}
