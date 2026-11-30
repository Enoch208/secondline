import { encodeAbiParameters, keccak256, type Address, type Hex } from "viem";

export const domainName = "SECONDLINE";
export const domainVersion = "2";

export function escrowDomain(chainId: number, verifyingContract: Address) {
  return { name: domainName, version: domainVersion, chainId, verifyingContract } as const;
}

export const migrationTypes = {
  Migration: [
    { name: "orderId", type: "uint256" },
    { name: "revision", type: "uint64" },
    { name: "outgoing", type: "address" },
    { name: "replacement", type: "address" },
    { name: "asset", type: "address" },
    { name: "itemsHash", type: "bytes32" },
    { name: "termsHash", type: "bytes32" },
    { name: "handoffHash", type: "bytes32" },
    { name: "expiry", type: "uint64" },
  ],
} as const;

export const refundConsentTypes = {
  RefundConsent: [
    { name: "orderId", type: "uint256" },
    { name: "milestoneId", type: "uint16" },
    { name: "revision", type: "uint64" },
    { name: "asset", type: "address" },
    { name: "amount", type: "uint256" },
    { name: "expiry", type: "uint64" },
  ],
} as const;

export const mutualSettlementTypes = {
  MutualSettlement: [
    { name: "orderId", type: "uint256" },
    { name: "milestoneId", type: "uint16" },
    { name: "revision", type: "uint64" },
    { name: "asset", type: "address" },
    { name: "providerAmount", type: "uint256" },
    { name: "resolutionHash", type: "bytes32" },
    { name: "expiry", type: "uint64" },
  ],
} as const;

export type MigrationItem = {
  readonly id: number;
  readonly oldAmount: bigint;
  readonly oldDueAt: bigint;
  readonly newAmount: bigint;
  readonly newDueAt: bigint;
};

export type Migration = {
  readonly orderId: bigint;
  readonly revision: bigint;
  readonly outgoing: Address;
  readonly replacement: Address;
  readonly asset: Address;
  readonly itemsHash: Hex;
  readonly termsHash: Hex;
  readonly handoffHash: Hex;
  readonly expiry: bigint;
};

const migrationItemTuple = {
  type: "tuple[]",
  components: [
    { name: "id", type: "uint16" },
    { name: "oldAmount", type: "uint256" },
    { name: "oldDueAt", type: "uint64" },
    { name: "newAmount", type: "uint256" },
    { name: "newDueAt", type: "uint64" },
  ],
} as const;

export function itemsHash(items: readonly MigrationItem[]): Hex {
  return keccak256(encodeAbiParameters([migrationItemTuple], [items]));
}

export function validateItems(items: readonly MigrationItem[]): string | null {
  if (items.length === 0) return "Select at least one milestone.";
  for (const [index, item] of items.entries()) {
    const previous = items[index - 1];
    if (previous !== undefined && item.id <= previous.id) return "Milestone ids must be strictly increasing.";
    if (item.newAmount <= 0n) return "Each new amount must be greater than zero.";
    if (item.newAmount > item.oldAmount) return "A replacement cannot raise a milestone budget in v2.";
  }
  return null;
}
