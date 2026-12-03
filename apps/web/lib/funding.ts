import type { TokenPin } from "@secondline/protocol";

import { tokenAvailability, type AssetInfo, type TokenRead } from "./assets";
import type { EscrowVersion } from "./deployment";

export type FundingStep = "approve" | "fund" | "reading";

export function fundingPlan({ native, allowance, total }: { readonly native: boolean; readonly allowance: bigint | null; readonly total: bigint }): FundingStep {
  if (native) return "fund";
  if (allowance === null) return "reading";
  return allowance >= total ? "fund" : "approve";
}

export function largerAllowance(allowance: bigint | null, total: bigint): boolean {
  return allowance !== null && allowance > total;
}

export type TokenOption =
  | { readonly status: "none" }
  | { readonly status: "reading"; readonly symbol: string }
  | { readonly status: "disabled"; readonly symbol: string | null; readonly reason: string }
  | { readonly status: "ready"; readonly info: AssetInfo };

export function tokenOption({ version, pin, read, failed }: {
  readonly version: EscrowVersion | null;
  readonly pin: TokenPin | null;
  readonly read: TokenRead | null;
  readonly failed: boolean;
}): TokenOption {
  if (version !== "v3") return { status: "none" };
  if (pin !== null && read === null && !failed) return { status: "reading", symbol: pin.symbol };
  const availability = tokenAvailability(pin, read);
  if (availability.status === "ready") return availability;
  return { status: "disabled", symbol: pin?.symbol ?? null, reason: availability.reason };
}

export type ReceiptRead = { readonly value: bigint | null; readonly failed: boolean };

export function allowanceAfterReceipt({ latest, atReceipt }: { readonly latest: bigint | null; readonly atReceipt: ReceiptRead | null }): {
  readonly value: bigint | null;
  readonly release: boolean;
} {
  if (atReceipt === null) return { value: latest, release: false };
  if (atReceipt.failed) return { value: latest, release: true };
  if (atReceipt.value === null) return { value: null, release: false };
  return { value: atReceipt.value, release: latest === atReceipt.value };
}
