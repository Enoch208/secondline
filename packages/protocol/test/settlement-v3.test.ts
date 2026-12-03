import { zeroAddress, zeroHash } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { describe, expect, it } from "vitest";

import { parseSignedSettlementV3, serializeSettlementV3, settlementV3Signer, settlementV3TypedData } from "../src/settlement-v3";
import { parseSignedSettlement, serializeSettlement } from "../src/settlement";

const signer = privateKeyToAccount("0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d");
const contract = "0x00000000000000000000000000000000000000aa";
const settlement = { orderId: 4n, milestoneId: 1, version: 6n, asset: zeroAddress, providerAmount: 30n, resolutionHash: zeroHash, expiry: 9_999n };
const v1Settlement = { orderId: 4n, milestoneId: 1, revision: 6n, asset: zeroAddress, providerAmount: 30n, resolutionHash: zeroHash, expiry: 9_999n };

describe("mutual settlements v3", () => {
  it("round-trips unchanged and recovers the signer", async () => {
    const signature = await signer.signTypedData(settlementV3TypedData(1990, contract, settlement));
    const parsed = parseSignedSettlementV3(JSON.stringify(serializeSettlementV3(1990, contract, settlement, signature)));
    expect(parsed).toEqual({ schema: "secondline.settlement/2", chainId: 1990, contract, settlement, signature });
    expect(await settlementV3Signer(parsed)).toBe(signer.address);
  });

  it("serialises bigints as decimal strings", async () => {
    const json = serializeSettlementV3(1990, contract, settlement, "0x12");
    expect(json.settlement).toMatchObject({ orderId: "4", version: "6", providerAmount: "30", expiry: "9999" });
  });

  it("recovers someone else when the version or split is edited", async () => {
    const signature = await signer.signTypedData(settlementV3TypedData(1990, contract, settlement));
    for (const edit of [{ version: 7n }, { providerAmount: 60n }]) {
      const edited = serializeSettlementV3(1990, contract, { ...settlement, ...edit }, signature);
      expect(await settlementV3Signer(parseSignedSettlementV3(JSON.stringify(edited)))).not.toBe(signer.address);
    }
  });

  it("keeps v1 and v3 files apart", async () => {
    const v3 = JSON.stringify(serializeSettlementV3(1990, contract, settlement, "0x12"));
    const v1 = JSON.stringify(serializeSettlement(1990, contract, v1Settlement, "0x12"));
    expect(() => parseSignedSettlementV3(v1)).toThrow();
    expect(() => parseSignedSettlement(v3)).toThrow();
  });

  it("rejects a valid v3 body relabelled as settlement/1", () => {
    const relabelled = JSON.stringify({ ...serializeSettlementV3(1990, contract, settlement, "0x12"), schema: "secondline.settlement/1" });
    expect(() => parseSignedSettlementV3(relabelled)).toThrow();
    expect(() => parseSignedSettlement(relabelled)).toThrow();
  });

  it("rejects a valid v1 body relabelled as settlement/2", () => {
    expect(() => parseSignedSettlement(JSON.stringify(serializeSettlement(1990, contract, v1Settlement, "0x12")))).not.toThrow();
    const relabelled = JSON.stringify({ ...serializeSettlement(1990, contract, v1Settlement, "0x12"), schema: "secondline.settlement/2" });
    expect(() => parseSignedSettlement(relabelled)).toThrow();
    expect(() => parseSignedSettlementV3(relabelled)).toThrow();
  });

  it("accepts only plain decimal strings in uint fields", () => {
    const json = serializeSettlementV3(1990, contract, settlement, "0x12");
    for (const bad of ["-1", "+1", "1.5", "1e3", "0x1", " 1", ""]) {
      for (const field of ["orderId", "version", "providerAmount", "expiry"]) {
        expect(() => parseSignedSettlementV3(JSON.stringify({ ...json, settlement: { ...json.settlement, [field]: bad } }))).toThrow();
      }
    }
  });
});
