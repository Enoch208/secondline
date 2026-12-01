"use client";

import { escrowAbi, type SupportedChainId } from "@secondline/protocol";
import { useState } from "react";
import type { Address, Hash, TransactionReceipt } from "viem";
import { useConfig, useConnection, type Config } from "wagmi";
import { getPublicClient } from "wagmi/actions";
import { deployment } from "./deployment";
import { escrow } from "./escrow";
import { classifyTxError } from "./tx-errors";
import { settleBroadcast, unknownOutcomeMessage, type TxPhase } from "./tx-phase";

export type { TxPhase } from "./tx-phase";

const receiptTimeoutMs = 180_000;

type EscrowCall = { readonly address: Address; readonly abi: typeof escrowAbi; readonly chainId: SupportedChainId };

function escrowCall(target: NonNullable<typeof escrow>): EscrowCall {
  return { address: target.address, abi: escrowAbi, chainId: target.chainId };
}

export type PrepareContext = { readonly config: Config; readonly call: EscrowCall; readonly account: Address };
export type Prepare = (context: PrepareContext) => Promise<() => Promise<Hash>>;

export function useWriteBlocker(): string | null {
  const connection = useConnection();
  if (escrow === null) return deployment.status === "missing" ? deployment.reason : "Escrow unavailable.";
  if (connection.status !== "connected") return "Connect a wallet to continue.";
  if (connection.chainId !== deployment.chain.id) return `Switch your wallet to ${deployment.chain.name}.`;
  return null;
}

export function useEscrowWrite() {
  const config = useConfig();
  const connection = useConnection();
  const blocker = useWriteBlocker();
  const [phase, setPhase] = useState<TxPhase>({ kind: "idle" });
  const busy = phase.kind === "simulating" || phase.kind === "signing" || phase.kind === "pending";
  const unresolved = phase.kind === "unknown" ? unknownOutcomeMessage : null;
  const writeBlocker = unresolved ?? blocker;

  async function broadcast(prepare: Prepare, target: NonNullable<typeof escrow>, account: Address): Promise<Hash | null> {
    try {
      setPhase({ kind: "simulating" });
      const send = await prepare({ config, call: escrowCall(target), account });
      setPhase({ kind: "signing" });
      return await send();
    } catch (error) {
      setPhase({ kind: "failed", failure: classifyTxError(error) });
      return null;
    }
  }

  async function run(prepare: Prepare): Promise<TransactionReceipt | null> {
    if (busy || writeBlocker !== null || escrow === null || connection.address === undefined) return null;
    const hash = await broadcast(prepare, escrow, connection.address);
    if (hash === null) return null;
    setPhase({ kind: "pending", hash });
    const client = getPublicClient(config, { chainId: escrow.chainId });
    const settled = await settleBroadcast(hash, (onCancelled) => {
      if (client === undefined) return Promise.reject(new Error("No RPC is available for this network"));
      return client.waitForTransactionReceipt({
        hash,
        timeout: receiptTimeoutMs,
        onReplaced: (replacement) => {
          if (replacement.reason === "cancelled") onCancelled();
        },
      });
    });
    setPhase(settled);
    return settled.kind === "confirmed" ? settled.receipt : null;
  }

  return { phase, busy, blocker: writeBlocker, run, reset: () => setPhase({ kind: "idle" }) };
}
