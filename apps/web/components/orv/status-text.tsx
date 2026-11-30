import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import type { ChipTone } from "./chip";

const DOT: Record<ChipTone, string> = {
  success: "bg-orv-success-ink",
  warning: "bg-orv-warning-ink",
  danger: "bg-orv-danger",
  info: "bg-primary",
  neutral: "bg-orv-ink-3",
};

const TEXT: Record<ChipTone, string> = {
  success: "text-foreground",
  warning: "text-orv-warning-ink",
  danger: "text-orv-danger",
  info: "text-foreground",
  neutral: "text-orv-ink-2",
};

export function StatusText({ tone = "neutral", className, children }: { tone?: ChipTone; className?: string; children: ReactNode }) {
  return (
    <span data-tone={tone} className={cn("inline-flex items-center gap-1.5 whitespace-nowrap text-[13px]", TEXT[tone], className)}>
      <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", DOT[tone])} />
      {children}
    </span>
  );
}
