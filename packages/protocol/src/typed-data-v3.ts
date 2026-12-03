import type { Address, Hex } from "viem";

export const domainNameV3 = "SECONDLINE";
export const domainVersionV3 = "3";

export function escrowDomainV3(chainId: number, verifyingContract: Address) {
  return { name: domainNameV3, version: domainVersionV3, chainId, verifyingContract } as const;
}

export const migrationV3Types = {
  Migration: [
    { name: "orderId", type: "uint256" },
    { name: "outgoing", type: "address" },
    { name: "replacement", type: "address" },
    { name: "asset", type: "address" },
    { name: "items", type: "MigrationItem[]" },
    { name: "termsHash", type: "bytes32" },
    { name: "handoffHash", type: "bytes32" },
    { name: "expiry", type: "uint64" },
  ],
  MigrationItem: [
    { name: "id", type: "uint16" },
    { name: "version", type: "uint64" },
    { name: "oldAmount", type: "uint256" },
    { name: "oldDueAt", type: "uint64" },
    { name: "newAmount", type: "uint256" },
    { name: "newDueAt", type: "uint64" },
  ],
} as const;

export const refundConsentV3Types = {
  RefundConsent: [
    { name: "orderId", type: "uint256" },
    { name: "milestoneId", type: "uint16" },
    { name: "version", type: "uint64" },
    { name: "asset", type: "address" },
    { name: "amount", type: "uint256" },
    { name: "expiry", type: "uint64" },
  ],
} as const;

export const mutualSettlementV3Types = {
  MutualSettlement: [
    { name: "orderId", type: "uint256" },
    { name: "milestoneId", type: "uint16" },
    { name: "version", type: "uint64" },
    { name: "asset", type: "address" },
    { name: "providerAmount", type: "uint256" },
    { name: "resolutionHash", type: "bytes32" },
    { name: "expiry", type: "uint64" },
  ],
} as const;

export type MigrationItemV3 = {
  readonly id: number;
  readonly version: bigint;
  readonly oldAmount: bigint;
  readonly oldDueAt: bigint;
  readonly newAmount: bigint;
  readonly newDueAt: bigint;
};

export type MigrationV3 = {
  readonly orderId: bigint;
  readonly outgoing: Address;
  readonly replacement: Address;
  readonly asset: Address;
  readonly items: readonly MigrationItemV3[];
  readonly termsHash: Hex;
  readonly handoffHash: Hex;
  readonly expiry: bigint;
};

export type SettlementV3 = {
  readonly orderId: bigint;
  readonly milestoneId: number;
  readonly version: bigint;
  readonly asset: Address;
  readonly providerAmount: bigint;
  readonly resolutionHash: Hex;
  readonly expiry: bigint;
};

export function validateItemsV3(items: readonly MigrationItemV3[]): string | null {
  if (items.length === 0) return "Select at least one milestone.";
  for (const [index, item] of items.entries()) {
    const previous = items[index - 1];
    if (previous !== undefined && item.id <= previous.id) return "Milestone ids must be strictly increasing.";
    if (item.newAmount <= 0n) return "Each new amount must be greater than zero.";
    if (item.newAmount > item.oldAmount) return "A replacement cannot raise a milestone budget in v3.";
  }
  return null;
}
