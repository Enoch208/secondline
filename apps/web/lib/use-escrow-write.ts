"use client";

import { useState } from "react";
import type { Address, Hash, TransactionReceipt } from "viem";
import { useConfig, useConnection, type Config } from "wagmi";
import { getPublicClient } from "wagmi/actions";
import { deployments, type EscrowTarget } from "./deployment";
import { useEscrowTarget } from "./escrow-context";
import { classifyTxError } from "./tx-errors";
import { replacedMessage, settleBroadcast, unknownOutcomeMessage, type TxPhase } from "./tx-phase";

export type { TxPhase } from "./tx-phase";

const receiptTimeoutMs = 180_000;

export type PrepareContext = { readonly config: Config; readonly target: EscrowTarget; readonly account: Address };
export type Prepare = (context: PrepareContext) => Promise<() => Promise<Hash>>;

export function useWriteBlocker(): string | null {
  const target = useEscrowTarget();
  const connection = useConnection();
  if (target === null) return deployments.reason;
  if (connection.status !== "connected") return "Connect a wallet to continue.";
  if (connection.chainId !== target.chain.id) return `Switch your wallet to ${target.chain.name}.`;
  return null;
}

export function useEscrowWrite() {
  const config = useConfig();
  const connection = useConnection();
  const target = useEscrowTarget();
  const blocker = useWriteBlocker();
  const [phase, setPhase] = useState<TxPhase>({ kind: "idle" });
  const busy = phase.kind === "simulating" || phase.kind === "signing" || phase.kind === "pending";
  const unresolved = phase.kind !== "unknown" ? null : phase.message === replacedMessage ? replacedMessage : unknownOutcomeMessage;
  const writeBlocker = unresolved ?? blocker;

  async function broadcast(prepare: Prepare, escrow: EscrowTarget, account: Address): Promise<Hash | null> {
    try {
      setPhase({ kind: "simulating" });
      const send = await prepare({ config, target: escrow, account });
      setPhase({ kind: "signing" });
      return await send();
    } catch (error) {
      setPhase({ kind: "failed", failure: classifyTxError(error) });
      return null;
    }
  }

  async function run(prepare: Prepare): Promise<TransactionReceipt | null> {
    if (busy || writeBlocker !== null || target === null || connection.address === undefined) return null;
    const hash = await broadcast(prepare, target, connection.address);
    if (hash === null) return null;
    setPhase({ kind: "pending", hash });
    const client = getPublicClient(config, { chainId: target.chain.id });
    const settled = await settleBroadcast(hash, (onReplaced) => {
      if (client === undefined) return Promise.reject(new Error("No RPC is available for this network"));
      return client.waitForTransactionReceipt({
        hash,
        timeout: receiptTimeoutMs,
        onReplaced: (replacement) => {
          onReplaced(replacement.reason);
        },
      });
    });
    setPhase(settled);
    return settled.kind === "confirmed" ? settled.receipt : null;
  }

  return { phase, busy, blocker: writeBlocker, run, reset: () => setPhase({ kind: "idle" }) };
}
