import { describe, expect, it } from "vitest";

import {
  deploymentRecordV3,
  deploymentSchemaV3,
  preflightRecord,
  preflightSchema,
  smokeRecordV3,
  smokeSchemaV3,
} from "./evidence";

const v3Fixture = {
  chainId: 31337,
  escrow: "0xCD8a1C3ba11CF5ECfa6267617243239504a98d90",
  deployTx: "0x9eaee8ef1f38aab96fac62b7250b40ccd68a6730b9a7189bd7f7fb7dac680265",
  deployBlock: 103,
  deployer: "0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266",
  runtimeCodeKeccak: "0x0bd203347f6a963127d5b5c4eaf53ddf43c7016f6d2c61dbfc19927256a64aaf",
  commit: "47f62434b2f06613167ec3496c92bfbbc0f1dcd1",
  compiler: "solc 0.8.28",
  evmVersion: "paris",
  optimizerRuns: 200,
  domainVersion: "3",
  nativeAsset: "0x0000000000000000000000000000000000000000",
  nativeCap: "1000000000000000000000",
  token: "0xb7278A61aa25c888815aFC32Ad3cC52fF24fE575",
  tokenCap: "1000000000000",
  reviewPeriodSeconds: "300",
  gracePeriodSeconds: "120",
  resolutionPeriodSeconds: "60",
  maxMilestones: "16",
  explorer: "http://127.0.0.1:8545/address/0xCD8a1C3ba11CF5ECfa6267617243239504a98d90",
  sourceVerified: false,
  recordedAt: "2026-12-03T06:54:30Z",
};

const smokeFixture = {
  chainId: 31337,
  escrow: v3Fixture.escrow,
  asset: v3Fixture.token,
  orderId: "1",
  recordedAt: "2026-12-03T07:00:00Z",
  steps: [{ step: "create order", tx: v3Fixture.deployTx, gasUsed: "210000" }],
};

const preflightFixture = {
  chainId: 1990,
  token: "0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5",
  symbol: "QUSDC",
  decimals: 6,
  codeKeccak: v3Fixture.runtimeCodeKeccak,
  proxyImplementationSlotEmpty: true,
  totalSupply: "1000000000",
  listingUrl: "https://example.com/listing",
  checkedAt: "2026-12-03T08:00:00Z",
  recipient: v3Fixture.deployer,
  transfer: { tx: v3Fixture.deployTx, units: "1000000", balanceAfter: "1000000" },
  passed: true,
  recordedAt: "2026-12-03T08:01:00Z",
};

describe("v3 evidence schemas", () => {
  it("parses a v3 deployment record", () => {
    expect(deploymentSchemaV3.parse(v3Fixture)).toEqual(v3Fixture);
  });

  it("rejects a v3 record without a token", () => {
    const { token: _token, ...rest } = v3Fixture;
    expect(deploymentSchemaV3.safeParse(rest).success).toBe(false);
  });

  it("parses a v3 smoke record and requires the asset", () => {
    expect(smokeSchemaV3.parse(smokeFixture).asset).toBe(v3Fixture.token);
    const { asset: _asset, ...rest } = smokeFixture;
    expect(smokeSchemaV3.safeParse(rest).success).toBe(false);
  });

  it("parses a preflight record with and without a transfer", () => {
    expect(preflightSchema.parse(preflightFixture)).toEqual(preflightFixture);
    expect(preflightSchema.parse({ ...preflightFixture, transfer: null, passed: false }).transfer).toBeNull();
  });

  it("rejects passed with a null transfer or a set proxy slot", () => {
    expect(preflightSchema.safeParse({ ...preflightFixture, transfer: null }).success).toBe(false);
    expect(preflightSchema.safeParse({ ...preflightFixture, proxyImplementationSlotEmpty: false }).success).toBe(false);
    expect(preflightSchema.safeParse({ ...preflightFixture, decimals: 18 }).success).toBe(false);
  });

  it("accepts a complete passing record and an in-progress one", () => {
    expect(preflightSchema.safeParse(preflightFixture).success).toBe(true);
    expect(preflightSchema.safeParse({ ...preflightFixture, transfer: null, passed: false }).success).toBe(true);
  });

  it("rejects non-digit numerics and non-https listings", () => {
    expect(preflightSchema.safeParse({ ...preflightFixture, totalSupply: "1e9" }).success).toBe(false);
    expect(preflightSchema.safeParse({ ...preflightFixture, listingUrl: "http://example.com" }).success).toBe(false);
    expect(deploymentSchemaV3.safeParse({ ...v3Fixture, tokenCap: "1.5" }).success).toBe(false);
    expect(smokeSchemaV3.safeParse({ ...smokeFixture, orderId: "x" }).success).toBe(false);
  });

  it("rejects a non-boolean passed", () => {
    expect(preflightSchema.safeParse({ ...preflightFixture, passed: "yes" }).success).toBe(false);
  });
});

describe("absent records", () => {
  it("give null", () => {
    expect(deploymentRecordV3(999999)).toBeNull();
    expect(smokeRecordV3(999999)).toBeNull();
    expect(preflightRecord(999999)).toBeNull();
  });
});
