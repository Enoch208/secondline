"use client";

import type { Address } from "viem";

import { OrvButton } from "@/components/orv";
import { qieNameNotice } from "@/lib/qie-id";
import { useQieLookup } from "@/lib/use-qie-name";

export function NameLookup({ value, onUse }: { readonly value: string; readonly onUse: (address: Address) => void }) {
  const lookup = useQieLookup(value);
  if (lookup.status === "idle") return null;
  if (lookup.status === "loading") return <p className="t-micro text-orv-ink-2">Looking up {lookup.name} on QIE ID…</p>;
  if (lookup.status === "missing") return <p className="t-micro text-orv-warning-ink">No QIE ID named {lookup.name} was found. Enter the 0x address instead.</p>;
  if (lookup.status === "error") return <p className="t-micro text-orv-warning-ink">QIE ID could not be reached ({lookup.message}). Enter the 0x address instead.</p>;
  return (
    <div className="flex flex-col gap-1.5 rounded-md bg-orv-ink-4 p-2.5">
      <p className="t-micro">
        <span className="font-mono">{lookup.name}</span> points to <span className="break-all font-mono">{lookup.address}</span>
      </p>
      <p className="t-micro text-orv-ink-2">{qieNameNotice} Confirm this address with the person before you fund.</p>
      <OrvButton size="sm" variant="secondary" className="w-fit" onClick={() => onUse(lookup.address)}>
        Use this address
      </OrvButton>
    </div>
  );
}
