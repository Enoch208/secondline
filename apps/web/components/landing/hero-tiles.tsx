"use client";

import { milestones, providers, qie, VIEW_REVISION, type ViewId } from "@/content/hero-data";
import { cn } from "@/lib/utils";

import { Label, MonoTick, Sub, TileShell, Value } from "./hero-parts";

export function ProvidersTile({ view }: { view: ViewId }) {
  const rows = providers(view);
  return (
    <TileShell>
      <Label>Providers</Label>
      <Value>{rows.length} on order</Value>
      <Sub>{rows.length > 1 ? `A → B on rev ${VIEW_REVISION.handoff}` : "Provider A only"}</Sub>
      <div aria-hidden className="mt-auto flex flex-col gap-2">
        {rows.map((u) => (
          <div key={u.name} className="grid grid-cols-[14px_1fr_48px] items-center gap-2">
            <MonoTick className="text-[10px] text-foreground">{u.name}</MonoTick>
            <div className="h-[7px] overflow-hidden rounded-full bg-[hsl(var(--primary)/0.12)]">
              <div className="h-full rounded-full bg-primary transition-[width] duration-500 ease-orv" style={{ width: `${(u.earned / u.assigned) * 100}%` }} />
            </div>
            <MonoTick className="tnum text-right text-[10px]">
              {u.earned}/{u.assigned}
            </MonoTick>
          </div>
        ))}
      </div>
    </TileShell>
  );
}

export function MilestoneTile({ view }: { view: ViewId }) {
  const rows = milestones(view);
  const settled = rows.filter((m) => m.state === "Settled").length;
  const submitted = rows.filter((m) => m.state === "Submitted").length;
  const maxV = Math.max(...rows.map((m) => m.original));
  const total = rows.reduce((s, m) => s + m.original, 0);
  return (
    <TileShell>
      <Label>Settled</Label>
      <Value>
        {settled}/{rows.length}
      </Value>
      <Sub>
        {submitted} submitted · {qie(rows.filter((m) => m.state !== "Settled").reduce((s, m) => s + m.amount, 0))} open
      </Sub>
      <div aria-hidden className="mt-auto">
        <div className="flex h-[30px] items-end gap-[2px]">
          {rows.map((m) => (
            <span
              key={m.id}
              className={cn(
                "flex-1 rounded-full transition-colors duration-300 ease-orv",
                m.state === "Settled" ? "bg-primary" : m.state === "Submitted" ? "bg-orv-warning" : "bg-orv-ink-3",
              )}
              style={{ flexGrow: m.original, height: `${40 + (m.original / maxV) * 60}%` }}
            />
          ))}
        </div>
        <div className="mt-2 flex">
          {rows.map((m) => (
            <MonoTick key={m.id} className="text-[9px]">
              <span style={{ display: "inline-block", width: `${(m.original / total) * 225}px` }}>{m.id}</span>
            </MonoTick>
          ))}
        </div>
      </div>
    </TileShell>
  );
}
