"use client";

import { escrowAbi, type SupportedChainId } from "@secondline/protocol";
import { useState } from "react";
import type { Address, Hash, TransactionReceipt } from "viem";
import { useConfig, useConnection, type Config } from "wagmi";
import { waitForTransactionReceipt } from "wagmi/actions";
import { deployment } from "./deployment";
import { escrow } from "./escrow";
import { classifyTxError, type TxFailure } from "./tx-errors";

type EscrowCall = { readonly address: Address; readonly abi: typeof escrowAbi; readonly chainId: SupportedChainId };

function escrowCall(target: NonNullable<typeof escrow>): EscrowCall {
  return { address: target.address, abi: escrowAbi, chainId: target.chainId };
}

export type PrepareContext = { readonly config: Config; readonly call: EscrowCall; readonly account: Address };
export type Prepare = (context: PrepareContext) => Promise<() => Promise<Hash>>;

export type TxPhase =
  | { readonly kind: "idle" }
  | { readonly kind: "simulating" }
  | { readonly kind: "signing" }
  | { readonly kind: "pending"; readonly hash: Hash }
  | { readonly kind: "confirmed"; readonly hash: Hash; readonly receipt: TransactionReceipt }
  | { readonly kind: "reverted"; readonly hash: Hash }
  | { readonly kind: "failed"; readonly failure: TxFailure };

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

  async function run(prepare: Prepare): Promise<TransactionReceipt | null> {
    if (busy || blocker !== null || escrow === null || connection.address === undefined) return null;
    try {
      setPhase({ kind: "simulating" });
      const send = await prepare({ config, call: escrowCall(escrow), account: connection.address });
      setPhase({ kind: "signing" });
      const hash = await send();
      setPhase({ kind: "pending", hash });
      const receipt = await waitForTransactionReceipt(config, { hash, chainId: escrow.chainId });
      setPhase(receipt.status === "success" ? { kind: "confirmed", hash, receipt } : { kind: "reverted", hash });
      return receipt.status === "success" ? receipt : null;
    } catch (error) {
      setPhase({ kind: "failed", failure: classifyTxError(error) });
      return null;
    }
  }

  return { phase, busy, blocker, run, reset: () => setPhase({ kind: "idle" }) };
}
