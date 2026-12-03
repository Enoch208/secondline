import { formatAmount } from "@secondline/protocol";

import type { AssetInfo } from "./assets";

export function shortfallFromBalances(escrowed: bigint, claimable: bigint, balance: bigint): bigint {
  const owed = escrowed + claimable;
  return owed > balance ? owed - balance : 0n;
}

export function firstLine(message: string): string {
  return message.split("\n")[0] ?? message;
}

export type ShortfallRead =
  | { readonly kind: "reading" }
  | { readonly kind: "value"; readonly value: bigint }
  | { readonly kind: "failed"; readonly message: string };

export function fundingPause(info: AssetInfo, read: ShortfallRead): string | null {
  if (read.kind === "reading") return `Checking the escrow's ${info.symbol} balance…`;
  if (read.kind === "failed") return firstLine(read.message);
  if (read.value === 0n) return null;
  return `The escrow's ${info.symbol} balance is ${formatAmount(read.value, info.decimals, info.symbol)} short of what it owes, so new deposits would cover the gap. Funding in ${info.symbol} is paused.`;
}
