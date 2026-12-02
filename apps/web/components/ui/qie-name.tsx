"use client";

import type { Address } from "viem";

import { qieNameNotice } from "@/lib/qie-id";
import { useQieName } from "@/lib/use-qie-name";

export function QieName({ address }: { readonly address: Address }) {
  const name = useQieName(address);
  if (name === null) return null;
  return (
    <span title={qieNameNotice} className="rounded-md bg-orv-ink-4 px-1.5 py-0.5 font-mono text-[11px] text-orv-ink-2">
      {name}
    </span>
  );
}
