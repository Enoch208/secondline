import { hashTypedData, keccak256, stringToHex, zeroAddress, type Address } from "viem";
import { describe, expect, it } from "vitest";
import {
  escrowDomainV3,
  migrationV3Types,
  mutualSettlementV3Types,
  refundConsentV3Types,
  validateItemsV3,
  type MigrationItemV3,
  type MigrationV3,
  type SettlementV3,
} from "../src/typed-data-v3";

const verifyingContract: Address = "0x0000000000000000000000000000000000003333";
const qusdc: Address = "0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5";
const expiry = 1_899_990_000n;

const items: readonly MigrationItemV3[] = [
  { id: 1, version: 3n, oldAmount: 60_000_000n, oldDueAt: 1_900_000_000n, newAmount: 50_000_000n, newDueAt: 1_900_086_400n },
  { id: 4, version: 1n, oldAmount: 25_000_000n, oldDueAt: 1_900_500_000n, newAmount: 25_000_000n, newDueAt: 1_900_600_000n },
];

const migration: MigrationV3 = {
  orderId: 7n,
  outgoing: "0x0000000000000000000000000000000000001111",
  replacement: "0x0000000000000000000000000000000000002222",
  asset: zeroAddress,
  items,
  termsHash: keccak256(stringToHex("terms")),
  handoffHash: keccak256(stringToHex("handoff")),
  expiry,
};

const migrationDigest = (message: MigrationV3, chainId = 1990) =>
  hashTypedData({
    domain: escrowDomainV3(chainId, verifyingContract),
    types: migrationV3Types,
    primaryType: "Migration",
    message,
  });

const item = (id: number, oldAmount: bigint, newAmount: bigint): MigrationItemV3 => ({
  id,
  version: 1n,
  oldAmount,
  oldDueAt: 1_000n,
  newAmount,
  newDueAt: 2_000n,
});

describe("v3 typed data", () => {
  it("matches the contract's migration vector", () => {
    expect(migrationDigest(migration)).toBe("0xf5ccf6ae24215d229f7ce314481e3f75596ebce95166860b83f634566445fe5a");
  });

  it("matches the contract's refund consent vector", () => {
    const digest = hashTypedData({
      domain: escrowDomainV3(1990, verifyingContract),
      types: refundConsentV3Types,
      primaryType: "RefundConsent",
      message: { orderId: 7n, milestoneId: 2, version: 4n, asset: zeroAddress, amount: 10n ** 18n, expiry },
    });
    expect(digest).toBe("0x69d811d1f645e904c7b0fce82fba514ecbcf8f9e6f5e3498b944487e5ab097e7");
  });

  it("matches the contract's settlement vector", () => {
    const settlement: SettlementV3 = {
      orderId: 7n,
      milestoneId: 2,
      version: 5n,
      asset: qusdc,
      providerAmount: 12_500_000n,
      resolutionHash: keccak256(stringToHex("resolution")),
      expiry,
    };
    const digest = hashTypedData({
      domain: escrowDomainV3(1990, verifyingContract),
      types: mutualSettlementV3Types,
      primaryType: "MutualSettlement",
      message: settlement,
    });
    expect(digest).toBe("0xd9b978d801e95bcfc20665505d346a9cac27303a7a335d429bcd08ee67c7397d");
  });

  it("binds each item version", () => {
    const bumped = [items[0]!, { ...items[1]!, version: 2n }];
    expect(migrationDigest({ ...migration, items: bumped })).not.toBe(migrationDigest(migration));
  });

  it("binds chain id", () => {
    expect(migrationDigest(migration, 1991)).not.toBe(migrationDigest(migration));
  });

  it("refuses empty, unsorted, duplicate, zero and increased items", () => {
    expect(validateItemsV3([])).not.toBeNull();
    expect(validateItemsV3([item(2, 5n, 5n), item(1, 5n, 5n)])).not.toBeNull();
    expect(validateItemsV3([item(1, 5n, 5n), item(1, 5n, 5n)])).not.toBeNull();
    expect(validateItemsV3([item(0, 5n, 0n)])).not.toBeNull();
    expect(validateItemsV3([item(0, 5n, 6n)])).toBe("A replacement cannot raise a milestone budget in v3.");
    expect(validateItemsV3([item(0, 60n, 50n), item(3, 10n, 10n)])).toBeNull();
  });
});
