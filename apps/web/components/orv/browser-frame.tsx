import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function BrowserFrame({
  title,
  date,
  status,
  className,
  children,
}: {
  title: string;
  date?: string;
  status?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden orv-sq bg-card text-card-foreground ring-1 ring-black/[0.04] dark:ring-white/[0.06]",
        className,
      )}
    >
      <div className="flex h-10 items-center gap-3 px-4">
        <span aria-hidden className="flex gap-1.5">
          <span className="size-2.5 rounded-full bg-[#FF5F57]" />
          <span className="size-2.5 rounded-full bg-[#FEBC2E]" />
          <span className="size-2.5 rounded-full bg-[#28C840]" />
        </span>
        <span className="t-micro min-w-0 truncate font-medium text-foreground">{title}</span>
        <span className="ml-auto flex shrink-0 items-center gap-2">
          {date ? <span className="t-mono-eyebrow text-[10px] text-orv-ink-2 max-[809.98px]:hidden">{date}</span> : null}
          {status}
        </span>
      </div>
      <div className="px-3 pb-3">{children}</div>
    </div>
  );
}
