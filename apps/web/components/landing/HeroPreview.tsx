"use client";

import { useState } from "react";

import { escrowSeries, ORDER, qie, totals, VIEW_LABEL, VIEW_REVISION, VIEWS, type ViewId } from "@/content/hero-data";
import { PREVIEW } from "@/content/landing-copy";
import { cn } from "@/lib/utils";

import { MilestonesTable, SourceSplit, TileShell, Label, Value, Sub, MonoTick, useFitScale, CANVAS_H, CANVAS_W } from "./hero-parts";
import { MilestoneTile, ProvidersTile } from "./hero-tiles";

function FundedTile({ view }: { view: ViewId }) {
  const t = totals(view);
  const bars = ORDER.funded / 5;
  const credited = (t.providerA + t.providerB) / 5;
  const escrow = t.escrow / 5;
  return (
    <TileShell accent>
      <Label>Funded escrow</Label>
      <Value>{qie(t.funded)}</Value>
      <Sub accent>
        4 milestones · {qie(t.providerA + t.providerB)} paid out
      </Sub>
      <div aria-hidden className="mt-auto flex h-11 items-stretch gap-[3px]">
        {Array.from({ length: bars }, (_, i) => (
          <span
            key={i}
            className="flex-1 rounded-full bg-current transition-opacity duration-300 ease-orv"
            style={{ opacity: i < credited ? 0.96 : i < credited + escrow ? 0.42 : 0.18 }}
          />
        ))}
      </div>
    </TileShell>
  );
}

function EscrowTile({ view }: { view: ViewId }) {
  const curve = escrowSeries(view).actual.map(([, v]) => v);
  const budget = ORDER.funded;
  const w = 225;
  const h = 46;
  const span = Math.max(1, curve.length - 1);
  const pts = curve.map((c, i) => [(i / span) * w, h - (c / budget) * (h - 4)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const last = pts[pts.length - 1] ?? [0, 0];
  const t = totals(view);
  return (
    <TileShell>
      <Label>In escrow</Label>
      <Value>{qie(t.escrow)}</Value>
      <Sub>
        {Math.round((t.escrow / budget) * 100)}% of the {qie(budget)} funded
      </Sub>
      <svg aria-hidden viewBox={`0 0 ${w} ${h + 6}`} className="mt-auto h-[52px] w-full overflow-visible">
        <defs>
          <linearGradient id="orv-cost-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="hsl(var(--primary))" stopOpacity="0.22" />
            <stop offset="1" stopColor="hsl(var(--primary))" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1="0" x2={w} y1="4" y2="4" stroke="currentColor" strokeOpacity="0.18" strokeDasharray="3 4" />
        <text x={w} y="0" textAnchor="end" className="fill-current font-mono text-[8px] uppercase opacity-50">
          funded
        </text>
        <path d={`${line} L${last[0]},${h} L0,${h} Z`} fill="url(#orv-cost-fill)" />
        <path d={line} fill="none" stroke="hsl(var(--primary))" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={last[0]} cy={last[1]} r="4" fill="hsl(var(--primary))" stroke="hsl(var(--background))" strokeWidth="2" />
      </svg>
    </TileShell>
  );
}

function EscrowChart({ view, onPick, interactive }: { view: ViewId; onPick: (v: ViewId) => void; interactive: boolean }) {
  const s = escrowSeries(view);
  const t = totals(view);
  const W = 640;
  const H = 150;
  const yMax = 100;
  const x = (r: number) => (r / s.maxRevision) * W;
  const y = (v: number) => H - (v / yMax) * H;
  const step = (pts: Array<[number, number]>) =>
    pts.map(([r, v], i) => (i === 0 ? `M${x(r)},${y(v)}` : `H${x(r).toFixed(1)} V${y(v).toFixed(1)}`)).join(" ");
  const actual = step(s.actual);
  const baseline = step(s.baseline);
  const end = s.actual[s.actual.length - 1] ?? [0, ORDER.funded];
  return (
    <div className="flex h-[284px] flex-col orv-sq orv-sq-22 bg-background p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[15px] font-medium tracking-[-0.02em]">Escrow by revision</p>
          <p className="mt-1.5 text-[12px] text-orv-ink-2">QIE still held after each order mutation</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="tnum flex h-7 items-center gap-1 whitespace-nowrap rounded-full bg-orv-ink-4 px-2.5 text-[11px] font-medium">
            <span className={t.customer ? "text-orv-success" : "text-orv-warning"}>{t.customer ? "▼" : "▲"}</span>
            {qie(t.customer)} credited back
          </span>
          <div className="flex gap-1" role={interactive ? "group" : undefined} aria-label={interactive ? "Step through revisions" : undefined}>
            {VIEWS.map((o) => {
              const on = o === view;
              const cls = cn(
                "h-7 whitespace-nowrap rounded-full px-3 text-[11px] font-medium transition-colors duration-200 ease-orv",
                on ? "bg-primary text-primary-foreground" : "border border-border bg-card text-foreground hover:bg-orv-surface-2",
              );
              return interactive ? (
                <button key={o} type="button" aria-pressed={on} onClick={() => onPick(o)} className={cn(cls, "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring")}>
                  {VIEW_LABEL[o]}
                </button>
              ) : (
                <span key={o} className={cn(cls, "inline-flex items-center")}>
                  {VIEW_LABEL[o]}
                </span>
              );
            })}
          </div>
        </div>
      </div>
      <div className="mt-4 flex flex-1 gap-3">
        <div aria-hidden className="flex flex-col justify-between pb-6 text-right">
          {[100, 75, 50, 25, 0].map((v) => (
            <MonoTick key={v} className="leading-none">
              {v}
            </MonoTick>
          ))}
        </div>
        <div className="flex flex-1 flex-col">
          <svg aria-hidden viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-[150px] w-full overflow-visible">
            <defs>
              <linearGradient id="orv-arrived-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="hsl(var(--primary))" stopOpacity="0.2" />
                <stop offset="1" stopColor="hsl(var(--primary))" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            {[0, 25, 50, 75, 100].map((v) => (
              <line key={v} x1="0" x2={W} y1={y(v)} y2={y(v)} stroke="currentColor" strokeOpacity={v === 0 ? 0.16 : 0.07} />
            ))}
            {[1, 2, 3].map((r) => (
              <line key={r} x1={x(r)} x2={x(r)} y1="0" y2={H} stroke="currentColor" strokeOpacity="0.05" />
            ))}
            <path d={`${actual} H${x(end[0])} V${H} H0 Z`} fill="url(#orv-arrived-fill)" />
            <path d={baseline} fill="none" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
            <path d={actual} fill="none" stroke="hsl(var(--primary))" strokeWidth="2.25" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            <circle cx={x(end[0])} cy={y(end[1])} r="4.5" fill="hsl(var(--primary))" stroke="hsl(var(--background))" strokeWidth="2" />
          </svg>
          <div aria-hidden className="mt-2.5 flex justify-between">
            {["Created", "Accepted", "M1 settled", "Handoff", "Submitted"].map((label) => (
              <MonoTick key={label}>{label}</MonoTick>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function HeroPreview({ interactive = true }: { interactive?: boolean }) {
  const [view, setView] = useState<ViewId>("handoff");
  const { ref, scale } = useFitScale();
  const t = totals(view);
  return (
    <div
      ref={ref}
      role="group"
      aria-label={`${PREVIEW.title}, revision ${VIEW_REVISION[view]}: ${qie(t.funded)} funded, ${qie(t.escrow)} in escrow, ${qie(t.customer)} credited to the customer. ${PREVIEW.caption}`}
      className="relative w-full overflow-hidden orv-sq"
      style={{ aspectRatio: `${CANVAS_W} / ${CANVAS_H}` }}
    >
      <div
        className="absolute left-0 top-0 origin-top-left overflow-hidden orv-sq orv-sq-38 bg-card text-card-foreground ring-1 ring-black/[0.05] dark:ring-white/[0.07]"
        style={{ width: CANVAS_W, height: CANVAS_H, transform: `scale(${scale})` }}
      >
        <div className="flex h-14 items-center gap-4 border-b border-border/70 px-7">
          <span aria-hidden className="flex gap-2">
            <span className="size-[13px] rounded-full bg-[#FF5F57]" />
            <span className="size-[13px] rounded-full bg-[#FEBC2E]" />
            <span className="size-[13px] rounded-full bg-[#28C840]" />
          </span>
          <span className="text-[15px] font-medium tracking-[-0.02em]">{PREVIEW.title}</span>
          <span className="ml-auto font-mono text-[12px] uppercase tracking-[0.08em] text-orv-ink-2">{PREVIEW.date}</span>
          <span className="flex h-8 items-center gap-2 rounded-full bg-orv-warning-bg px-3.5 font-mono text-[11px] uppercase tracking-[0.1em] text-orv-warning-ink">
            <span aria-hidden className="size-1.5 rounded-full bg-current" /> {PREVIEW.chip}
          </span>
        </div>
        <div className="flex flex-col gap-5 p-6">
          <div className="grid grid-cols-4 gap-5">
            <FundedTile view={view} />
            <EscrowTile view={view} />
            <ProvidersTile view={view} />
            <MilestoneTile view={view} />
          </div>
          <div className="grid grid-cols-[1fr_380px] gap-5">
            <EscrowChart view={view} onPick={setView} interactive={interactive} />
            <SourceSplit view={view} />
          </div>
          <MilestonesTable view={view} />
        </div>
      </div>
    </div>
  );
}
