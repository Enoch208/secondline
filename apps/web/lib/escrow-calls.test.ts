import { escrowAbi, escrowCommonAbi, escrowV3Abi, qieMainnet } from "@secondline/protocol";
import type { Address } from "viem";
import { describe, expect, it } from "vitest";

import type { EscrowTarget, EscrowVersion } from "./deployment";
import { escrowCalls, v2Call, v3Call } from "./escrow-calls";

const address: Address = "0x087780141702e87917bC1606dbEa341654a7D527";
const target = (version: EscrowVersion): EscrowTarget => ({ version, chain: qieMainnet, address, fromBlock: 1n });

describe("escrow calls pick the ABI for each version", () => {
  it("shares the common ABI and keeps v2's own ABI for v2-only calls", () => {
    const calls = escrowCalls(target("v2"));
    expect(calls.common).toEqual({ address, chainId: 1990, abi: escrowCommonAbi });
    expect(calls.versioned).toEqual({ version: "v2", call: { address, chainId: 1990, abi: escrowAbi } });
    expect(v2Call(calls.versioned).abi).toBe(escrowAbi);
  });

  it("uses the v3 ABI for v3 calls and refuses to send v2-format writes there", () => {
    const calls = escrowCalls(target("v3"));
    expect(calls.common.abi).toBe(escrowCommonAbi);
    expect(calls.versioned).toEqual({ version: "v3", call: { address, chainId: 1990, abi: escrowV3Abi } });
    expect(() => v2Call(calls.versioned)).toThrow("Nothing was sent.");
    expect(v3Call(calls.versioned).abi).toBe(escrowV3Abi);
  });

  it("refuses to send v3-format writes to the v2 escrow", () => {
    expect(() => v3Call(escrowCalls(target("v2")).versioned)).toThrow("This step uses the v3 escrow format and cannot run on the v2 escrow. Nothing was sent.");
  });
});
