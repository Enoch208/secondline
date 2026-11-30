import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function Tile({ accent = false, label, value, sub, children }: {
  accent?: boolean;
  label: string;
  value: string;
  sub: string;
  children?: ReactNode;
}) {
  return (
    <div className={cn("flex min-h-[132px] flex-col orv-sq orv-sq-12 p-4", accent ? "bg-primary text-primary-foreground" : "bg-card text-card-foreground")}>
      <p className={cn("t-label", accent && "opacity-90")}>{label}</p>
      <p className="tnum mt-2 truncate text-[32px] font-medium leading-none tracking-[-0.04em] max-[809.98px]:text-[28px]">{value}</p>
      <p className={cn("t-micro mt-1.5", accent ? "opacity-75" : "text-orv-ink-2")}>{sub}</p>
      {children ? <div className="mt-auto pt-3">{children}</div> : null}
    </div>
  );
}

export function TileSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div aria-hidden className="grid grid-cols-4 gap-3 max-[1199.98px]:grid-cols-2">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="h-[132px] animate-pulse orv-sq orv-sq-12 bg-orv-ink-4 motion-reduce:animate-none" />
      ))}
    </div>
  );
}
