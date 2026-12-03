import type { Hash, TransactionReceipt } from "viem";
import { describe, expect, it } from "vitest";

import { settleBroadcast } from "./tx-phase";

const sent: Hash = "0x1111111111111111111111111111111111111111111111111111111111111111";

const receipt = (status: TransactionReceipt["status"]): TransactionReceipt => ({
  blockHash: "0x2222222222222222222222222222222222222222222222222222222222222222",
  blockNumber: 12_287_595n,
  contractAddress: null,
  cumulativeGasUsed: 400_000n,
  effectiveGasPrice: 1_125_000_000n,
  from: "0xf7F294cA92f2594cA4BAC009FD3488E817a48389",
  gasUsed: 400_000n,
  logs: [],
  logsBloom: "0x00",
  status,
  to: "0x087780141702e87917bC1606dbEa341654a7D527",
  transactionHash: sent,
  transactionIndex: 0,
  type: "eip1559",
});

describe("a broadcast transaction is never reported as not sent", () => {
  it("confirms a successful receipt", async () => {
    const phase = await settleBroadcast(sent, async () => receipt("success"));
    expect(phase.kind).toBe("confirmed");
  });

  it("reports a mined revert as reverted and keeps its hash", async () => {
    expect(await settleBroadcast(sent, async () => receipt("reverted"))).toEqual({ kind: "reverted", hash: sent });
  });

  it("keeps the hash and reports an unknown outcome when the receipt cannot be read", async () => {
    const phase = await settleBroadcast(sent, async () => {
      throw new Error("HTTP request failed");
    });
    expect(phase.kind).toBe("unknown");
    expect("hash" in phase ? phase.hash : null).toBe(sent);
  });

  it("reports a transaction cancelled in the wallet as cancelled, not confirmed", async () => {
    const phase = await settleBroadcast(sent, async (onReplaced) => {
      onReplaced("cancelled");
      return receipt("success");
    });
    expect(phase).toEqual({ kind: "cancelled", hash: sent });
  });

  it("never confirms a transaction replaced by a different one", async () => {
    const phase = await settleBroadcast(sent, async (onReplaced) => {
      onReplaced("replaced");
      return receipt("success");
    });
    expect(phase).toEqual({
      kind: "unknown",
      hash: sent,
      message: "A different transaction replaced this one. Check your wallet's history before trying again.",
    });
  });

  it("does not confirm a replacement that reverted either", async () => {
    const phase = await settleBroadcast(sent, async (onReplaced) => {
      onReplaced("replaced");
      return receipt("reverted");
    });
    expect(phase.kind).toBe("unknown");
  });

  it("still confirms a repriced transaction, which is the same call", async () => {
    const phase = await settleBroadcast(sent, async (onReplaced) => {
      onReplaced("repriced");
      return receipt("success");
    });
    expect(phase.kind).toBe("confirmed");
  });
});
