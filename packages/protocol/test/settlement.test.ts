import { zeroAddress, zeroHash } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { describe, expect, it } from "vitest";

import { parseSignedSettlement, serializeSettlement, settlementSigner, settlementTypedData } from "../src/settlement";

const provider = privateKeyToAccount("0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d");
const contract = "0x00000000000000000000000000000000000000aa";
const settlement = { orderId: 4n, milestoneId: 1, revision: 6n, asset: zeroAddress, providerAmount: 30n, resolutionHash: zeroHash, expiry: 9_999n };

describe("mutual settlements", () => {
  it("round-trip and recover the provider", async () => {
    const signature = await provider.signTypedData(settlementTypedData(1990, contract, settlement));
    const parsed = parseSignedSettlement(JSON.stringify(serializeSettlement(1990, contract, settlement, signature)));
    expect(await settlementSigner(parsed)).toBe(provider.address);
  });

  it("recovers someone else when the split is edited", async () => {
    const signature = await provider.signTypedData(settlementTypedData(1990, contract, settlement));
    const edited = serializeSettlement(1990, contract, { ...settlement, providerAmount: 60n }, signature);
    expect(await settlementSigner(parseSignedSettlement(JSON.stringify(edited)))).not.toBe(provider.address);
  });
});
