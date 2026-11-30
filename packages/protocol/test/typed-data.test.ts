import { encodeAbiParameters, hashTypedData, keccak256, zeroAddress, type Hex } from "viem";
import { describe, expect, it } from "vitest";
import { escrowDomain, itemsHash, migrationTypes, validateItems, type MigrationItem } from "../src/typed-data";

const item = (id: number, oldAmount: bigint, newAmount: bigint): MigrationItem => ({
  id,
  oldAmount,
  oldDueAt: 1_000n,
  newAmount,
  newDueAt: 2_000n,
});

const zero32: Hex = `0x${"00".repeat(32)}`;
const contract = "0x00000000000000000000000000000000000000aa";

describe("migration items", () => {
  it("hashes the canonical ABI tuple-array encoding", () => {
    const items = [item(1, 60n, 50n)];
    const manual = keccak256(
      encodeAbiParameters(
        [{ type: "tuple[]", components: [{ type: "uint16" }, { type: "uint256" }, { type: "uint64" }, { type: "uint256" }, { type: "uint64" }] }],
        [items.map((entry) => [entry.id, entry.oldAmount, entry.oldDueAt, entry.newAmount, entry.newDueAt] as const)],
      ),
    );
    expect(itemsHash(items)).toBe(manual);
  });

  it("refuses empty, unsorted, duplicate, zero and increased items", () => {
    expect(validateItems([])).not.toBeNull();
    expect(validateItems([item(2, 5n, 5n), item(1, 5n, 5n)])).not.toBeNull();
    expect(validateItems([item(1, 5n, 5n), item(1, 5n, 5n)])).not.toBeNull();
    expect(validateItems([item(0, 5n, 0n)])).not.toBeNull();
    expect(validateItems([item(0, 5n, 6n)])).not.toBeNull();
    expect(validateItems([item(0, 60n, 50n), item(3, 10n, 10n)])).toBeNull();
  });
});

describe("migration digest", () => {
  const message = {
    orderId: 7n,
    revision: 3n,
    outgoing: "0x00000000000000000000000000000000000000b1",
    replacement: "0x00000000000000000000000000000000000000b2",
    asset: zeroAddress,
    itemsHash: itemsHash([item(1, 60n, 50n)]),
    termsHash: zero32,
    handoffHash: zero32,
    expiry: 9_999n,
  } as const;
  const digest = (chainId: number, revision: bigint) =>
    hashTypedData({
      domain: escrowDomain(chainId, contract),
      types: migrationTypes,
      primaryType: "Migration",
      message: { ...message, revision },
    });

  it("binds chain id and revision", () => {
    expect(digest(1990, 3n)).not.toBe(digest(1983, 3n));
    expect(digest(1990, 3n)).not.toBe(digest(1990, 4n));
    expect(digest(1990, 3n)).toBe(digest(1990, 3n));
  });
});
