"use client";

import { useEffect, useRef, useState } from "react";

import { Icon, Invoice01Icon } from "@/components/icon";
import { holderSplit, milestones, ORDER, VIEW_LABEL, VIEW_REVISION, type MilestoneState, type ViewId } from "@/content/hero-data";
import { cn } from "@/lib/utils";

export const CANVAS_W = 1200;
export const CANVAS_H = 864;

export function useFitScale() {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(760 / CANVAS_W);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setScale(el.clientWidth / CANVAS_W);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, scale };
}

export function TileShell({ accent = false, className, children }: { accent?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "flex h-[200px] flex-col orv-sq orv-sq-22 p-6",
        accent
          ? "bg-primary text-primary-foreground shadow-[0_18px_36px_-18px_hsl(var(--primary)/0.75)]"
          : "bg-background text-foreground",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Label({ children }: { children: React.ReactNode }) {
  return <p className="text-[13px] font-medium leading-none tracking-[-0.01em]">{children}</p>;
}

export function Value({ children }: { children: React.ReactNode }) {
  return <p className="tnum mt-4 text-[38px] font-medium leading-none tracking-[-0.045em]">{children}</p>;
}

export function Sub({ children, accent = false }: { children: React.ReactNode; accent?: boolean }) {
  return <p className={cn("mt-2.5 text-[12px] leading-none tracking-[-0.01em]", accent ? "text-white/75 dark:text-black/65" : "text-orv-ink-2")}>{children}</p>;
}

export function MonoTick({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("font-mono text-[10px] uppercase tracking-[0.06em] text-orv-ink-2", className)}>{children}</span>;
}

const SHADES = [1, 0.66, 0.4, 0.22];

export function SourceSplit({ view }: { view: ViewId }) {
  const split = holderSplit(view);
  const total = split.reduce((s, r) => s + r.value, 0);
  const r = 54;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="flex h-[284px] flex-col orv-sq orv-sq-22 bg-background p-6">
      <p className="text-[15px] font-medium tracking-[-0.02em]">Where the money is</p>
      <p className="mt-1.5 text-[12px] text-orv-ink-2">QIE by holder · {VIEW_LABEL[view]}</p>
      <div className="mt-auto flex items-center gap-6">
        <div className="relative size-[136px] shrink-0">
          <svg aria-hidden viewBox="0 0 136 136" className="size-full -rotate-90">
            <circle cx="68" cy="68" r={r} fill="none" stroke="hsl(var(--primary) / 0.1)" strokeWidth="15" />
            {split.map((s, i) => {
              const len = (s.value / total) * c;
              const seg = (
                <circle
                  key={s.name}
                  cx="68"
                  cy="68"
                  r={r}
                  fill="none"
                  stroke="hsl(var(--primary))"
                  strokeOpacity={SHADES[i] ?? 0.2}
                  strokeWidth="15"
                  strokeLinecap="round"
                  strokeDasharray={`${Math.max(0, len - 4)} ${c}`}
                  strokeDashoffset={-offset}
                  className="transition-[stroke-dasharray,stroke-dashoffset] duration-500 ease-orv"
                />
              );
              offset += len;
              return seg;
            })}
          </svg>
          <div className="absolute inset-0 grid place-items-center text-center">
            <div>
              <p className="tnum text-[26px] font-medium leading-none tracking-[-0.04em]">{total}</p>
              <MonoTick className="mt-1 block text-[9px]">{ORDER.symbol}</MonoTick>
            </div>
          </div>
        </div>
        <ul className="flex flex-1 flex-col">
          {split.map((s, i) => (
            <li key={s.name} className="flex items-center gap-2.5 border-b border-border/70 py-2 text-[12.5px] last:border-0">
              <span aria-hidden className="size-2 rounded-full" style={{ background: `hsl(var(--primary) / ${SHADES[i] ?? 0.2})` }} />
              <span>{s.name}</span>
              <span className="tnum ml-auto font-medium">{s.pct}%</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const DOT: Record<MilestoneState, string> = {
  Settled: "bg-orv-live",
  Submitted: "bg-orv-warning",
  Reassigned: "bg-primary",
  Open: "bg-orv-ink-3",
};

export function MilestonesTable({ view }: { view: ViewId }) {
  const rows = milestones(view);
  return (
    <div className="flex h-[236px] flex-col overflow-hidden orv-sq orv-sq-22 bg-background">
      <div className="flex items-center justify-between px-6 pb-3 pt-5">
        <p className="text-[15px] font-medium tracking-[-0.02em]">Milestones</p>
        <div className="flex items-center gap-3">
          <span className="flex h-7 items-center gap-1.5 rounded-full bg-orv-info-bg px-3 font-mono text-[10px] uppercase tracking-[0.08em] text-orv-info-ink">
            <span aria-hidden className="size-1.5 rounded-full bg-current" /> Rev {VIEW_REVISION[view]}
          </span>
          <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-orv-ink-2">
            <span aria-hidden className="size-1.5 rounded-full bg-primary" /> {rows.length} milestones
          </span>
        </div>
      </div>
      <ul className="flex flex-1 flex-col border-t border-border/70">
        {rows.map((r) => (
          <li key={r.id} className="grid flex-1 grid-cols-[14px_34px_minmax(0,1fr)_120px_86px_64px_96px] items-center gap-3 border-b border-border/70 px-6 text-[13px] last:border-0">
            <span aria-hidden className={cn("size-2 rounded-full", DOT[r.state])} />
            <span aria-hidden className="grid size-[30px] place-items-center rounded-full bg-card text-orv-ink-2 ring-1 ring-border">
              <Icon icon={Invoice01Icon} size={14} />
            </span>
            <span className="flex min-w-0 items-baseline gap-2.5">
              <span className="font-medium">{r.id}</span>
              <span className="truncate text-orv-ink-2">{r.title}</span>
            </span>
            <span className="justify-self-start rounded-full bg-orv-ink-4 px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-[0.08em] text-orv-ink-2">
              Provider {r.assignee}
            </span>
            <span className={cn(r.state === "Reassigned" ? "font-medium text-primary" : "text-foreground")}>{r.state}</span>
            <span className="tnum text-right font-medium">{r.amount === r.original ? r.amount : `${r.original}→${r.amount}`}</span>
            <span className="tnum text-right text-orv-ink-2">{r.due}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
